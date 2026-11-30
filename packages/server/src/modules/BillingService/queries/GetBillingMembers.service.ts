import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { TenantUser } from '@/modules/Tenancy/TenancyModels/models/TenantUser.model';

/** The current organisation's members, as the billing service sees them. */
@Injectable()
export class GetBillingMembersService {
  constructor(
    @Inject(TenantUser.name)
    private readonly tenantUserModel: TenantModelProxy<typeof TenantUser>,
  ) {}

  public async list() {
    const users = await this.tenantUserModel()
      .query()
      .withGraphFetched('role')
      .orderBy('id', 'asc');

    return {
      members: users.map((user) => ({
        id: user.id,
        systemUserId: user.systemUserId,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        active: !!user.active,
        invitedAt: user.invitedAt ?? null,
        inviteAcceptedAt: user.inviteAcceptedAt ?? null,
        role: user.role
          ? { id: user.role.id, slug: user.role.slug, name: user.role.name }
          : null,
      })),
    };
  }

  /** @throws {NotFoundException} */
  public async find(memberId: number): Promise<TenantUser> {
    const member = await this.tenantUserModel().query().findById(memberId);

    if (!member) {
      throw new NotFoundException('The member was not found.');
    }
    return member;
  }
}
