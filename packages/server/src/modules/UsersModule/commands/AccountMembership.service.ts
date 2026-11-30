import { Inject, Injectable } from '@nestjs/common';
import { Knex } from 'knex';
import { ModelObject } from 'objection';
import { SystemUser } from '@/modules/System/models/SystemUser';
import { UserTenant } from '@/modules/System/models/UserTenant.model';
import { UserInvite } from '../models/InviteUser.model';

/**
 * Where an organisation's reach over a person's account ends. One account can
 * belong to several organisations, and none of them owns it.
 */
@Injectable()
export class AccountMembershipService {
  constructor(
    @Inject(UserTenant.name)
    private readonly userTenantModel: typeof UserTenant,

    @Inject(UserInvite.name)
    private readonly userInviteModel: typeof UserInvite,
  ) {}

  /**
   * Whether the account exists only for the given organisation: it has no
   * membership or invite elsewhere, and it was not there before this
   * organisation invited it. Only then may the organisation change or delete
   * the account rather than just its own membership.
   */
  public async isAccountOnlyHere(
    account: ModelObject<SystemUser>,
    tenantId: number,
    trx?: Knex.Transaction,
  ): Promise<boolean> {
    if (account.password && account.tenantId !== tenantId) {
      return false;
    }
    const membership = await this.userTenantModel
      .query(trx)
      .findOne({ userId: account.id })
      .whereNot('tenantId', tenantId);

    if (membership) {
      return false;
    }
    const invite = await this.userInviteModel
      .query(trx)
      .findOne({ userId: account.id })
      .whereNot('tenantId', tenantId);

    return !invite;
  }
}
