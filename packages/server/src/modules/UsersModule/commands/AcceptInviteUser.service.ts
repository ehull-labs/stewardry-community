import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import * as moment from 'moment';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ClsService } from 'nestjs-cls';
import { Knex } from 'knex';
import {
  IAcceptInviteEventPayload,
  ICheckInviteEventPayload,
} from '../Users.types';
import { SystemUser } from '@/modules/System/models/SystemUser';
import { UserTenant } from '@/modules/System/models/UserTenant.model';
import { events } from '@/common/events/events';
import { hashPassword } from '@/modules/Auth/Auth.utils';
import { TenantModel } from '@/modules/System/models/TenantModel';
import { SystemKnexConnection } from '@/modules/System/SystemDB/SystemDB.constants';
import { ServiceError } from '@/modules/Items/ServiceError';
import { ERRORS } from '../Users.constants';
import { UserInvite } from '../models/InviteUser.model';
import { ModelObject } from 'objection';
import { InviteUserDto } from '../dtos/InviteUser.dto';
import { PlanLimitsService } from '@/modules/PlanEntitlements/PlanLimits.service';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { TenantUser } from '@/modules/Tenancy/TenancyModels/models/TenantUser.model';
import { isDeactivated } from '@/modules/Auth/Auth.utils';

interface InviteAcceptResponseDto {
  inviteToken: { email: string; token: string; createdAt: Date };
  orgName: string;
  existingAccount: boolean;
}

@Injectable()
export class AcceptInviteUserService {
  constructor(
    @Inject(SystemUser.name)
    private readonly systemUserModel: typeof SystemUser,

    @Inject(TenantModel.name)
    private readonly tenantModel: typeof TenantModel,

    @Inject(UserTenant.name)
    private readonly userTenantModel: typeof UserTenant,

    @Inject(UserInvite.name)
    private readonly userInviteModel: typeof UserInvite,

    @Inject(TenantUser.name)
    private readonly tenantUserModel: TenantModelProxy<typeof TenantUser>,
    private readonly eventEmitter: EventEmitter2,
    private readonly cls: ClsService,
    @Inject(SystemKnexConnection)
    private readonly systemKnex: Knex,
    private readonly planLimits: PlanLimitsService,
  ) {}

  /**
   * Accepts an invite for someone with no account yet, creating it from the
   * details they give. A link alone can never touch an account that exists:
   * see `acceptInviteAsSignedInUser`.
   * @param {string} token
   * @param {InviteUserDto} inviteUserDTO
   * @throws {ServiceErrors}
   * @returns {Promise<void>}
   */
  public async acceptInvite(
    token: string,
    inviteUserDTO: InviteUserDto,
  ): Promise<void> {
    await this.assertAccountNotSetUp(
      await this.getInviteTokenOrThrowError(token),
    );
    const member = await this.prepareToJoin(token);

    // Hash the given password.
    const hashedPassword = await hashPassword(inviteUserDTO.password);

    // Accept the invite under a single system-database transaction.
    const { systemUser, tenant, inviteToken } =
      await this.systemKnex.transaction(async (trx) => {
        // Retrieve the invite token or throw not found error.
        const inviteToken = await this.getInviteTokenOrThrowError(token, trx);

        // A second invite for the same email may have got here first.
        await this.assertAccountNotSetUp(inviteToken, trx);

        // Sets the invited user details after invite accepting.
        const systemUser = await this.systemUserModel
          .query(trx)
          .updateAndFetchById(inviteToken.userId, {
            ...inviteUserDTO,
            inviteAcceptedAt: moment().format('YYYY-MM-DD'),
            password: hashedPassword,
            tenantId: inviteToken.tenantId,
          });
        const tenant = await this.linkMember(inviteToken, member, trx);

        return { systemUser, tenant, inviteToken };
      });
    await this.emitAccepted(inviteToken, systemUser, tenant, inviteUserDTO);
  }

  /**
   * Accepts an invite for an account that already exists. The session is the
   * proof of who is accepting, so the account itself is not changed at all.
   * @param {string} token
   * @param {number} userId - The signed-in account.
   * @throws {ServiceErrors}
   * @returns {Promise<void>}
   */
  public async acceptInviteAsSignedInUser(
    token: string,
    userId: number,
  ): Promise<void> {
    const invite = await this.getInviteTokenOrThrowError(token);

    if (invite.userId !== userId) {
      throw new ServiceError(
        ERRORS.INVITE_NOT_FOR_THIS_ACCOUNT,
        'This invite was sent to a different account.',
        null,
        HttpStatus.FORBIDDEN,
      );
    }
    const member = await this.prepareToJoin(token);

    const { tenant, inviteToken } = await this.systemKnex.transaction(
      async (trx) => {
        const inviteToken = await this.getInviteTokenOrThrowError(token, trx);
        const tenant = await this.linkMember(inviteToken, member, trx);

        return { tenant, inviteToken };
      },
    );
    const systemUser = await this.systemUserModel.query().findById(userId);

    await this.emitAccepted(inviteToken, systemUser, tenant);
  }

  /**
   * Refuses when the invited email already has a usable account.
   */
  private async assertAccountNotSetUp(
    inviteToken: ModelObject<UserInvite>,
    trx?: Knex.Transaction,
  ): Promise<void> {
    const query = this.systemUserModel.query(trx).findById(inviteToken.userId);
    const account = await (trx ? query.forUpdate() : query);

    if (account?.password) {
      throw new ServiceError(
        ERRORS.INVITE_REQUIRES_SIGN_IN,
        'Sign in to accept this invite.',
      );
    }
  }

  /**
   * Selects the invite's organisation, validates it has room and returns the
   * member row waiting for this person.
   */
  private async prepareToJoin(token: string): Promise<ModelObject<TenantUser>> {
    const { userId } = await this.assertPlanHasRoom(token);

    const member = await this.tenantUserModel()
      .query()
      .findOne({ systemUserId: userId });

    if (!member) {
      throw new ServiceError(ERRORS.INVITE_TOKEN_INVALID);
    }
    return member;
  }

  /**
   * Makes the person a member of the invite's organisation and spends that
   * organisation's invite, leaving any other organisation's invite waiting.
   */
  private async linkMember(
    inviteToken: ModelObject<UserInvite>,
    member: ModelObject<TenantUser>,
    trx: Knex.Transaction,
  ): Promise<TenantModel> {
    await this.userInviteModel
      .query(trx)
      .where({ userId: inviteToken.userId, tenantId: inviteToken.tenantId })
      .delete();

    // Retrieve the tenant to get the organizationId for CLS.
    const tenant = await this.tenantModel
      .query(trx)
      .findById(inviteToken.tenantId);

    // Link the invited user to the tenant as a member so they can sign in.
    // Someone deactivated while their invite was pending joins deactivated.
    await this.userTenantModel.query(trx).insert({
      userId: inviteToken.userId,
      tenantId: inviteToken.tenantId,
      role: 'member',
      active: !isDeactivated(member),
    });
    return tenant;
  }

  /**
   * Triggers `onUserAcceptInvite` under the invite's organisation.
   */
  private async emitAccepted(
    inviteToken: ModelObject<UserInvite>,
    user: ModelObject<SystemUser>,
    tenant: TenantModel,
    inviteUserDTO?: InviteUserDto,
  ): Promise<void> {
    // Set CLS values for tenant context before triggering sync events.
    this.cls.set('userId', user.id);
    this.cls.set('organizationId', tenant.organizationId);

    await this.eventEmitter.emitAsync(events.inviteUser.acceptInvite, {
      inviteToken,
      user,
      inviteUserDTO,
    } as IAcceptInviteEventPayload);
  }

  /**
   * Validates the plan of the organisation that sent the invite has room. This
   * route carries no organisation header, so the invite decides which it is.
   * @param {string} token - The invite token.
   */
  private async assertPlanHasRoom(
    token: string,
  ): Promise<ModelObject<UserInvite>> {
    const inviteToken = await this.getInviteTokenOrThrowError(token);
    const tenant = await this.tenantModel
      .query()
      .findById(inviteToken.tenantId);

    this.cls.set('organizationId', tenant.organizationId);
    await this.planLimits.assertCanAcceptInvite(inviteToken.userId);

    return inviteToken;
  }

  /**
   * Validate the given invite token.
   * @param {string} token - the given token string.
   * @throws {ServiceError}
   */
  public async checkInvite(token: string): Promise<InviteAcceptResponseDto> {
    const inviteToken = await this.getInviteTokenOrThrowError(token);

    // Find the tenant that associated to the given token.
    const tenant = await this.tenantModel
      .query()
      .findById(inviteToken.tenantId)
      .withGraphFetched('metadata');

    const account = await this.systemUserModel
      .query()
      .findById(inviteToken.userId);

    // Triggers `onUserCheckInvite` event.
    await this.eventEmitter.emitAsync(events.inviteUser.checkInvite, {
      inviteToken,
      tenant,
    } as ICheckInviteEventPayload);

    // Explicitly convert to plain object to ensure all fields are serialized
    const result = {
      inviteToken: {
        email: inviteToken.email,
        token: inviteToken.token,
        createdAt: inviteToken.createdAt,
      },
      orgName: tenant.metadata.name,
      existingAccount: !!account?.password,
    };
    return result;
  }

  /**
   * Retrieve invite model from the given token or throw error.
   * @param {string} token - Then given token string.
   * @throws {ServiceError}
   * @returns {Invite}
   */
  private getInviteTokenOrThrowError = async (
    token: string,
    trx?: Knex.Transaction,
  ): Promise<ModelObject<UserInvite>> => {
    const inviteToken = await this.userInviteModel
      .query(trx)
      .modify('notExpired')
      .findOne('token', token);

    if (!inviteToken) {
      throw new ServiceError(ERRORS.INVITE_TOKEN_INVALID);
    }
    return inviteToken;
  };

  /**
   * Validate the given user email and phone number uniquine.
   * @param {IInviteUserInput} inviteUserInput
   */
  private validateUserPhoneNumberNotExists = async (
    phoneNumber: string,
  ): Promise<void> => {
    const foundUser = await SystemUser.query().findOne({ phoneNumber });

    if (foundUser) {
      throw new ServiceError(ERRORS.PHONE_NUMBER_EXISTS);
    }
  };
}
