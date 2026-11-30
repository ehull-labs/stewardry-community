import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { events } from '@/common/events/events';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { TenantUser } from '@/modules/Tenancy/TenancyModels/models/TenantUser.model';
import { ITenantUserEditedPayload } from '../Users.types';
import { EditUserDto } from '../dtos/EditUser.dto';
import { ServiceError } from '@/modules/Items/ServiceError';
import { ERRORS } from '../Users.constants';
import { ModelObject } from 'objection';
import { SystemUser } from '@/modules/System/models/SystemUser';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { PlanLimitsService } from '@/modules/PlanEntitlements/PlanLimits.service';
import { AccountMembershipService } from './AccountMembership.service';

@Injectable()
export class EditUserService {
  constructor(
    @Inject(TenantUser.name)
    private readonly tenantUserModel: TenantModelProxy<typeof TenantUser>,
    private readonly eventEmitter: EventEmitter2,
    private readonly tenancyContext: TenancyContext,
    private readonly planLimits: PlanLimitsService,
    private readonly accountMembership: AccountMembershipService,

    @Inject(SystemUser.name)
    private readonly systemUserModel: typeof SystemUser,
  ) {}

  /**
   * Creates a new user.
   * @param {number} userId - User id.
   * @param {IUserDTO} editUserDTO - Edit user DTO.
   * @return {Promise<ISystemUser>}
   */
  public async editUser(
    userId: number,
    editUserDTO: EditUserDto,
  ): Promise<any> {
    const { email } = editUserDTO;
    const authorizedUser = await this.tenancyContext.getSystemUser();

    // Retrieve the tenant user or throw not found service error.
    const oldTenantUser = await this.tenantUserModel()
      .query()
      .findById(userId)
      .throwIfNotFound();

    // Validate cannot mutate the authorized user.
    this.validateMutateRoleNotAuthorizedUser(
      oldTenantUser,
      editUserDTO,
      authorizedUser,
    );
    // Validate user email should be unique.
    await this.validateUserEmailUniquiness(email, userId);

    // Validate the new email can't reach an account beyond this organisation.
    await this.validateEmailChange(oldTenantUser, email);

    // Validates the plan has room if the member moves to a role that counts.
    // An inactive member counts only when reactivated.
    if (oldTenantUser.active) {
      await this.planLimits.assertCanChangeRole(
        oldTenantUser.roleId,
        editUserDTO.roleId,
      );
    }
    // Updates the tenant user.
    const tenantUser = await this.tenantUserModel()
      .query()
      .updateAndFetchById(userId, {
        firstName: editUserDTO.firstName,
        lastName: editUserDTO.lastName,
        email: editUserDTO.email,
        roleId: editUserDTO.roleId,
      });
    // Triggers `onTenantUserEdited` event.
    await this.eventEmitter.emitAsync(events.tenantUser.onEdited, {
      userId,
      editUserDTO,
      tenantUser,
      oldTenantUser,
    } as ITenantUserEditedPayload);

    return tenantUser;
  }

  /**
   * Validate the given user email should be unique in the storage.
   * @param {string} email - User email.
   * @param {number} userId - User id.
   */
  async validateUserEmailUniquiness(email: string, userId: number) {
    const userByEmail = await this.tenantUserModel()
      .query()
      .findOne('email', email)
      .whereNot('id', userId);

    if (userByEmail) {
      throw new ServiceError(ERRORS.EMAIL_ALREADY_EXISTS);
    }
  }

  /**
   * An email is how a person signs in and recovers their password, so a change
   * here is a change to their account. That's only for this organisation to
   * make if the account is its alone, and never onto another person's email.
   * @param {ModelObject<TenantUser>} tenantUser - The member as stored.
   * @param {string} email - The email asked for.
   */
  private async validateEmailChange(
    tenantUser: ModelObject<TenantUser>,
    email: string,
  ) {
    if (!email || email.toLowerCase() === tenantUser.email?.toLowerCase()) {
      return;
    }
    const { id: tenantId } = await this.tenancyContext.getTenant();
    const account = await this.systemUserModel
      .query()
      .findById(tenantUser.systemUserId);

    if (
      account &&
      !(await this.accountMembership.isAccountOnlyHere(account, tenantId))
    ) {
      throw new ServiceError(
        ERRORS.EMAIL_BELONGS_TO_ACCOUNT,
        "This email belongs to the person's own account. Only they can change it.",
      );
    }
    const taken = await this.systemUserModel
      .query()
      .findOne({ email })
      .whereNot('id', tenantUser.systemUserId ?? 0);

    if (taken) {
      throw new ServiceError(ERRORS.EMAIL_ALREADY_EXISTS);
    }
  }

  /**
   * Validate the authorized user cannot mutate its role.
   * @param {ITenantUser} oldTenantUser - Old tenant user.
   * @param {IEditUserDTO} editUserDTO - Edit user dto.
   * @param {ISystemUser} authorizedUser - Authorized user.
   */
  validateMutateRoleNotAuthorizedUser(
    oldTenantUser: ModelObject<TenantUser>,
    editUserDTO: EditUserDto,
    authorizedUser: ModelObject<SystemUser>,
  ) {
    if (
      authorizedUser.id === oldTenantUser.systemUserId &&
      editUserDTO.roleId !== oldTenantUser.roleId
    ) {
      throw new ServiceError(ERRORS.CANNOT_AUTHORIZED_USER_MUTATE_ROLE);
    }
  }
}
