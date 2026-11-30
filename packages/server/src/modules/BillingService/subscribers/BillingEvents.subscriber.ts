import { Inject, Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { ClsService } from 'nestjs-cls';
import { ModelObject } from 'objection';
import { events } from '@/common/events/events';
import { IAuthSignedUpEventPayload } from '@/modules/Auth/Auth.interfaces';
import { IWorkspaceCreatedEventPayload } from '@/modules/ee/Workspaces/Workspaces.types';
import {
  IAcceptInviteEventPayload,
  ITenantUserActivatedPayload,
  ITenantUserDeletedPayload,
  ITenantUserEditedPayload,
  ITenantUserInactivatedPayload,
} from '@/modules/UsersModule/Users.types';
import { IMarketplaceAppInstallationEventPayload } from '@/modules/Marketplace/Marketplace.types';
import { ICompanyProfileChangedEventPayload } from '@/modules/CompaniesHouse/CompanyProfile.types';
import { IOrganizationArchiveEventPayload } from '@/modules/OrganizationArchive/OrganizationArchive.types';
import { SystemUser } from '@/modules/System/models/SystemUser';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { TenantUser } from '@/modules/Tenancy/TenancyModels/models/TenantUser.model';
import { DispatchBillingEventService } from '../commands/DispatchBillingEvent.service';
import { BILLING_EVENTS } from '../BillingService.constants';

/**
 * Turns the core's own domain events into billing events.
 *
 * Every handler returns early when no billing service is configured, before
 * reading anything. None of the hooks below fires inside an open database
 * transaction, so an event is only ever queued for something committed.
 *
 * Membership follows who counts as a member: an active user who has accepted
 * their invite. Inviting someone is not joining; deleting a user who never
 * joined, or who already left, is not leaving.
 */
@Injectable()
export class BillingEventsSubscriber {
  private readonly logger = new Logger(BillingEventsSubscriber.name);

  constructor(
    private readonly dispatcher: DispatchBillingEventService,
    private readonly cls: ClsService,
    @Inject(SystemUser.name)
    private readonly systemUserModel: typeof SystemUser,
    @Inject(TenantUser.name)
    private readonly tenantUserModel: TenantModelProxy<typeof TenantUser>,
  ) {}

  @OnEvent(events.auth.signUp)
  async onSignedUp({ signupDTO, tenant, user }: IAuthSignedUpEventPayload) {
    if (!this.dispatcher.enabled()) return;

    await this.dispatcher.dispatch(
      BILLING_EVENTS.OrganizationCreated,
      tenant.organizationId,
      {
        tenant_id: tenant.id,
        source: 'signup',
        referral_code: signupDTO.referralCode ?? null,
        owner: ownerOf(user),
      },
    );
  }

  @OnEvent(events.workspace.created)
  async onWorkspaceCreated({
    tenantId,
    organizationId,
    userId,
  }: IWorkspaceCreatedEventPayload) {
    if (!this.dispatcher.enabled()) return;

    const user = await this.systemUserModel
      .query()
      .findById(userId)
      .catch((error) => {
        this.logger.error(`Could not read the owner: ${messageOf(error)}`);
        return undefined;
      });
    await this.dispatcher.dispatch(
      BILLING_EVENTS.OrganizationCreated,
      organizationId,
      {
        tenant_id: tenantId,
        source: 'workspace',
        referral_code: null,
        owner: ownerOf(user ?? ({ id: userId } as SystemUser)),
      },
    );
  }

  @OnEvent(events.workspace.deleted)
  async onWorkspaceDeleted({
    tenantId,
    organizationId,
  }: {
    tenantId: number;
    organizationId: string;
  }) {
    if (!this.dispatcher.enabled()) return;

    await this.dispatcher.dispatch(
      BILLING_EVENTS.OrganizationDeleted,
      organizationId,
      { tenant_id: tenantId },
    );
  }

  @OnEvent(events.organization.archived)
  async onOrganizationArchived({
    tenantId,
    organizationId,
  }: IOrganizationArchiveEventPayload) {
    if (!this.dispatcher.enabled()) return;

    await this.dispatcher.dispatch(
      BILLING_EVENTS.OrganizationArchived,
      organizationId,
      { tenant_id: tenantId },
    );
  }

  @OnEvent(events.organization.restored)
  async onOrganizationRestored({
    tenantId,
    organizationId,
  }: IOrganizationArchiveEventPayload) {
    if (!this.dispatcher.enabled()) return;

    await this.dispatcher.dispatch(
      BILLING_EVENTS.OrganizationRestored,
      organizationId,
      { tenant_id: tenantId },
    );
  }

  @OnEvent(events.inviteUser.acceptInvite)
  async onInviteAccepted({ user }: IAcceptInviteEventPayload) {
    if (!this.dispatcher.enabled()) return;

    try {
      const member = await this.tenantUserModel()
        .query()
        .findOne({ systemUserId: user.id });
      if (!member) return;

      await this.memberEvent(BILLING_EVENTS.MemberJoined, member, {
        reason: 'invite_accepted',
      });
    } catch (error) {
      this.logger.error(`Could not send member.joined: ${messageOf(error)}`);
    }
  }

  @OnEvent(events.tenantUser.onActivated)
  async onMemberActivated({ tenantUser }: ITenantUserActivatedPayload) {
    if (!this.dispatcher.enabled() || !tenantUser.inviteAcceptedAt) return;

    await this.memberEvent(BILLING_EVENTS.MemberJoined, tenantUser, {
      reason: 'activated',
    });
  }

  @OnEvent(events.tenantUser.onInactivated)
  async onMemberInactivated({ tenantUser }: ITenantUserInactivatedPayload) {
    if (!this.dispatcher.enabled() || !tenantUser.inviteAcceptedAt) return;

    await this.memberEvent(BILLING_EVENTS.MemberLeft, tenantUser, {
      reason: 'inactivated',
    });
  }

  @OnEvent(events.tenantUser.onDeleted)
  async onMemberDeleted({ tenantUser }: ITenantUserDeletedPayload) {
    if (
      !this.dispatcher.enabled() ||
      !tenantUser ||
      !tenantUser.active ||
      !tenantUser.inviteAcceptedAt
    ) {
      return;
    }
    await this.memberEvent(BILLING_EVENTS.MemberLeft, tenantUser, {
      reason: 'deleted',
    });
  }

  @OnEvent(events.tenantUser.onEdited)
  async onMemberEdited({
    tenantUser,
    oldTenantUser,
  }: ITenantUserEditedPayload) {
    if (
      !this.dispatcher.enabled() ||
      !oldTenantUser ||
      oldTenantUser.roleId === tenantUser.roleId
    ) {
      return;
    }
    await this.memberEvent(BILLING_EVENTS.MemberRoleChanged, tenantUser, {
      previous_role_id: oldTenantUser.roleId,
    });
  }

  @OnEvent(events.marketplace.appInstalled)
  async onAppInstalled(payload: IMarketplaceAppInstallationEventPayload) {
    await this.appEvent(BILLING_EVENTS.AppInstalled, payload);
  }

  @OnEvent(events.marketplace.appUninstalled)
  async onAppUninstalled(payload: IMarketplaceAppInstallationEventPayload) {
    await this.appEvent(BILLING_EVENTS.AppUninstalled, payload);
  }

  @OnEvent(events.companyProfile.changed)
  async onCompanyProfileChanged({
    organizationId,
    source,
  }: ICompanyProfileChangedEventPayload) {
    if (!this.dispatcher.enabled()) return;

    await this.dispatcher.dispatch(
      BILLING_EVENTS.CompanyProfileChanged,
      organizationId,
      { source },
    );
  }

  private async memberEvent(
    type:
      | typeof BILLING_EVENTS.MemberJoined
      | typeof BILLING_EVENTS.MemberLeft
      | typeof BILLING_EVENTS.MemberRoleChanged,
    member: ModelObject<TenantUser>,
    extra: Record<string, unknown>,
  ) {
    await this.dispatcher.dispatch(type, this.cls.get('organizationId'), {
      member_id: member.id,
      user_id: member.systemUserId ?? null,
      email: member.email ?? null,
      role_id: member.roleId ?? null,
      ...extra,
    });
  }

  private async appEvent(
    type:
      | typeof BILLING_EVENTS.AppInstalled
      | typeof BILLING_EVENTS.AppUninstalled,
    {
      organizationId,
      installationId,
      appSlug,
    }: IMarketplaceAppInstallationEventPayload,
  ) {
    if (!this.dispatcher.enabled()) return;

    await this.dispatcher.dispatch(type, organizationId, {
      app_slug: appSlug,
      installation_id: installationId,
    });
  }
}

const ownerOf = (user: Partial<SystemUser>) => ({
  user_id: user.id,
  email: user.email ?? null,
  first_name: user.firstName ?? null,
  last_name: user.lastName ?? null,
});

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);
