import { events } from '@/common/events/events';
import { ApiKeyModel } from '@/modules/Auth/models/ApiKey.model';
import { SystemUser } from '@/modules/System/models/SystemUser';
import { UserTenant } from '@/modules/System/models/UserTenant.model';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { Knex } from 'knex';
import { SystemKnexConnection } from '@/modules/System/SystemDB/SystemDB.constants';
import { AccountMembershipService } from '../commands/AccountMembership.service';
import { ITenantUserDeletedPayload } from '../Users.types';
import { UserInvite } from '../models/InviteUser.model';

@Injectable()
export class SyncTenantUserDeleteSubscriber {
  constructor(
    @Inject(SystemUser.name)
    private readonly systemUserModel: typeof SystemUser,
    @Inject(UserInvite.name)
    private readonly inviteModel: typeof UserInvite,
    @Inject(UserTenant.name)
    private readonly userTenantModel: typeof UserTenant,
    @Inject(ApiKeyModel.name)
    private readonly apiKeyModel: typeof ApiKeyModel,
    private readonly tenancyContext: TenancyContext,
    private readonly accountMembership: AccountMembershipService,
    @Inject(SystemKnexConnection)
    private readonly systemKnex: Knex,
  ) {}

  /**
   * Ends the person's membership once the tenant user is deleted. Their account
   * goes too only if it existed for this organisation alone.
   * @param {ITenantUserDeletedPayload} payload -
   */
  @OnEvent(events.tenantUser.onDeleted)
  async syncSystemUserOnceUserDeleted({
    tenantUser,
  }: ITenantUserDeletedPayload) {
    const userId = tenantUser.systemUserId;
    const { id: tenantId } = await this.tenancyContext.getTenant();

    // All of it or none of it: a half-removed person keeps a key or a login.
    await this.systemKnex.transaction(async (trx) => {
      // A withdrawn invite's link must stop working with the membership.
      await this.inviteModel.query(trx).where({ userId, tenantId }).delete();
      await this.userTenantModel
        .query(trx)
        .where({ userId, tenantId })
        .delete();

      // Coming back later must not bring old keys back to life.
      await this.apiKeyModel
        .query(trx)
        .where({ userId, tenantId })
        .whereNull('revokedAt')
        .patch({ revokedAt: new Date() });

      const account = await this.systemUserModel.query(trx).findById(userId);

      if (!account) return;

      const onlyHere = await this.accountMembership.isAccountOnlyHere(
        account,
        tenantId,
        trx,
      );
      if (onlyHere) {
        await this.systemUserModel.query(trx).deleteById(userId);
      } else if (account.defaultTenantId === tenantId) {
        await this.systemUserModel
          .query(trx)
          .findById(userId)
          .patch({ defaultTenantId: null });
      }
    });
  }
}
