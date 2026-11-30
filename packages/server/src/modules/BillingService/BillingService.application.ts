import { Injectable, NotFoundException } from '@nestjs/common';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { PlanEntitlementsService } from '@/modules/PlanEntitlements/PlanEntitlements.service';
import { PlanUsageService } from '@/modules/PlanEntitlements/PlanUsage.service';
import { RolesApplication } from '@/modules/Roles/Roles.application';
import { CreateRoleDto } from '@/modules/Roles/dtos/Role.dto';
import { UsersApplication } from '@/modules/UsersModule/Users.application';
import { GetCompanyProfileService } from '@/modules/CompaniesHouse/queries/GetCompanyProfile.service';
import { OrganizationArchiveService } from '@/modules/OrganizationArchive/OrganizationArchive.service';
import { ServiceError } from '@/modules/Items/ServiceError';
import { InviteMemberDto } from './dtos/Members.dto';
import { SetPlanRecordService } from './commands/SetPlanRecord.service';
import { SignBillingLaunchService } from './commands/SignBillingLaunch.service';
import { ListOrganizationsQueryDto } from './dtos/ListOrganizationsQuery.dto';
import { GetBillingMembersService } from './queries/GetBillingMembers.service';
import { GetBillingRolesService } from './queries/GetBillingRoles.service';
import { ListOrganizationsService } from './queries/ListOrganizations.service';
import { SetPlanRecordDto } from './dtos/PlanRecord.dto';

/** The company-profile dates the billing service may read. */
const PROFILE_DATE_FIELDS = [
  'incorporationDate',
  'accountingReferenceDay',
  'accountingReferenceMonth',
  'lastAccountsMadeUpTo',
  'nextAccountsPeriodStart',
  'nextAccountsPeriodEnd',
  'nextAccountsDue',
] as const;

/**
 * Everything the billing service can do, in one place. Each method acts on
 * the organisation the token guard put in context, except that `launch` acts
 * on the signed-in person's, and `listOrganizations` spans them all.
 */
@Injectable()
export class BillingServiceApplication {
  constructor(
    private readonly tenancyContext: TenancyContext,
    private readonly setPlanRecordService: SetPlanRecordService,
    private readonly planEntitlements: PlanEntitlementsService,
    private readonly planUsage: PlanUsageService,
    private readonly rolesApplication: RolesApplication,
    private readonly usersApplication: UsersApplication,
    private readonly getCompanyProfile: GetCompanyProfileService,
    private readonly organizationArchive: OrganizationArchiveService,
    private readonly signBillingLaunch: SignBillingLaunchService,
    private readonly listOrganizationsService: ListOrganizationsService,
    private readonly billingMembers: GetBillingMembersService,
    private readonly billingRoles: GetBillingRolesService,
  ) {}

  public launch() {
    return this.signBillingLaunch.signLaunch();
  }

  public listOrganizations(query: ListOrganizationsQueryDto) {
    return this.listOrganizationsService.list(query);
  }

  public async archive() {
    const { organizationId } = await this.tenancyContext.getTenant();

    return this.organizationArchive.archive(organizationId);
  }

  public async setPlan(dto: SetPlanRecordDto) {
    return planRecordResponse(
      await this.setPlanRecordService.setPlanRecord(dto),
    );
  }

  public async getPlan() {
    const tenant = await this.tenancyContext.getTenant();
    const record = await this.planEntitlements.currentRecord(tenant.id);

    if (!record) {
      throw new NotFoundException(
        'The billing service has not set a plan for this organisation.',
      );
    }
    return planRecordResponse(record);
  }

  public getUsage() {
    return this.planUsage.usage();
  }

  public getMembers() {
    return this.billingMembers.list();
  }

  /**
   * Invites someone to the organisation. An email that already has an account
   * keeps it: they join by signing in as themselves.
   */
  public async inviteMember(dto: InviteMemberDto) {
    await this.billingRoles.assertExists(dto.roleId);

    const { invitedUser } = await this.usersApplication.sendInvite(dto);
    const member = await this.billingMembers.find(invitedUser.id);

    return {
      id: member.id,
      systemUserId: member.systemUserId,
      email: member.email,
      roleId: member.roleId,
      invitedAt: member.invitedAt,
    };
  }

  public async removeMember(memberId: number) {
    await this.removableMember(memberId);
    await this.usersApplication.deleteUser(memberId);

    return { id: memberId };
  }

  /** Safe to repeat: a member already inactive stays so. */
  public async deactivateMember(memberId: number) {
    const member = await this.removableMember(memberId);

    if (member.active) {
      await this.usersApplication.inactivateUser(memberId);
    }
    return { id: memberId, active: false };
  }

  /** Safe to repeat: a member already active stays so. */
  public async activateMember(memberId: number) {
    const member = await this.removableMember(memberId);

    if (!member.active) {
      await this.usersApplication.activateUser(memberId);
    }
    return { id: memberId, active: true };
  }

  /** The member, unless they don't exist or own the organisation. */
  private async removableMember(memberId: number) {
    const member = await this.billingMembers.find(memberId);
    const owner = await this.tenancyContext.getSystemUser();

    if (owner && member.systemUserId === owner.id) {
      throw new ServiceError(
        'CANNOT_REMOVE_OWNER',
        "The organisation's owner cannot be removed or deactivated.",
      );
    }
    return member;
  }

  public getRoles() {
    return this.billingRoles.list();
  }

  public async createRole(dto: CreateRoleDto) {
    const role = await this.rolesApplication.createRole(dto);
    return { id: role.id, name: role.name, slug: role.slug ?? null };
  }

  /** Changes only the member's role, keeping their other details. */
  public async assignMemberRole(memberId: number, roleId: number) {
    const member = await this.billingMembers.find(memberId);

    await this.usersApplication.editUser(memberId, {
      firstName: member.firstName,
      lastName: member.lastName,
      email: member.email,
      roleId,
    });
    return { id: memberId, roleId };
  }

  public async getCompanyProfileDates() {
    const metadata = await this.tenancyContext.getTenantMetadata();
    const organizationName = metadata?.name ?? null;
    const profile = await this.getCompanyProfile.execute();

    if (!profile) {
      return { organizationName, found: false };
    }
    const dates = Object.fromEntries(
      PROFILE_DATE_FIELDS.map((field) => [
        field,
        profile.effective[field] ?? null,
      ]),
    );
    const { lastAccountsType } = profile.verified;

    return {
      organizationName,
      found: true,
      ...dates,
      fetchedAt: profile.provenance.fetchedAt,
      // From the register, never an override: it backs a claim about the
      // company. Null means the register hasn't been asked since this was
      // added, which is not the same as `none`, so the field is left out.
      ...(lastAccountsType ? { lastAccountsType } : {}),
    };
  }
}

const planRecordResponse = (record: {
  planCode: string;
  features?: string[] | null;
  limits?: Record<string, number> | null;
  uncountedRoles?: Array<number | string> | null;
  updatedAt?: Date;
}) => ({
  planCode: record.planCode,
  features: record.features ?? [],
  limits: record.limits ?? {},
  uncountedRoles: record.uncountedRoles ?? [],
  updatedAt: record.updatedAt ?? null,
});
