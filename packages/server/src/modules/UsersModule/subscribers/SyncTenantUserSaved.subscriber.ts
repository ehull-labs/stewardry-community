import { Inject, Injectable } from '@nestjs/common';
import {
  ITenantUserActivatedPayload,
  ITenantUserEditedPayload,
  ITenantUserInactivatedPayload,
} from '../Users.types';
import { OnEvent } from '@nestjs/event-emitter';
import { SystemUser } from '@/modules/System/models/SystemUser';
import { UserTenant } from '@/modules/System/models/UserTenant.model';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { events } from '@/common/events/events';
import { AccountMembershipService } from '../commands/AccountMembership.service';

@Injectable()
export class SyncTenantUserMutateSubscriber {
  constructor(
    @Inject(SystemUser.name)
    private readonly systemUserModel: typeof SystemUser,

    @Inject(UserTenant.name)
    private readonly userTenantModel: typeof UserTenant,

    private readonly tenancyContext: TenancyContext,
    private readonly accountMembership: AccountMembershipService,
  ) {}

  /**
   * Passes an edit on to the account, when the account is this organisation's
   * alone. Otherwise the edit stays on the member row: what one organisation
   * calls someone is not for it to change everywhere.
   * @param {ITenantUserEditedPayload} payload
   */
  @OnEvent(events.tenantUser.onEdited)
  async syncSystemUserOnceEdited({ tenantUser }: ITenantUserEditedPayload) {
    const { id: tenantId } = await this.tenancyContext.getTenant();
    const account = await this.systemUserModel
      .query()
      .findById(tenantUser.systemUserId);

    if (
      !account ||
      !(await this.accountMembership.isAccountOnlyHere(account, tenantId))
    ) {
      return;
    }
    await this.systemUserModel.query().findById(account.id).patch({
      firstName: tenantUser.firstName,
      lastName: tenantUser.lastName,
      email: tenantUser.email,
    });
  }

  /**
   * Reactivates the membership in this organisation.
   * @param {ITenantUserActivatedPayload} payload -
   */
  @OnEvent(events.tenantUser.onActivated)
  async syncMembershipOnceActivated({
    tenantUser,
  }: ITenantUserActivatedPayload) {
    await this.setMembershipActive(tenantUser.systemUserId, true);
  }

  /**
   * Deactivates the membership in this organisation. The account, and the
   * person's place in any other organisation, are left alone.
   * @param {ITenantUserInactivatedPayload} payload -
   */
  @OnEvent(events.tenantUser.onInactivated)
  async syncMembershipOnceInactivated({
    tenantUser,
  }: ITenantUserInactivatedPayload) {
    await this.setMembershipActive(tenantUser.systemUserId, false);
  }

  private async setMembershipActive(userId: number, active: boolean) {
    const { id: tenantId } = await this.tenancyContext.getTenant();

    await this.userTenantModel
      .query()
      .where({ userId, tenantId })
      .patch({ active });
  }
}
