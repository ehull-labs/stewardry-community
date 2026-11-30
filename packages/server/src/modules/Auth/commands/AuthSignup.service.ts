import * as crypto from 'crypto';
import * as moment from 'moment';
import { events } from '@/common/events/events';
import { ServiceError } from '@/modules/Items/ServiceError';
import { SystemUser } from '@/modules/System/models/SystemUser';
import { TenantsManagerService } from '@/modules/TenantDBManager/TenantsManager';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { isEmpty } from 'class-validator';
import { AuthSignupDto } from '../dtos/AuthSignup.dto';
import {
  IAuthSignedUpEventPayload,
  IAuthSigningUpEventPayload,
} from '../Auth.interfaces';
import { ERRORS } from '../Auth.constants';
import { hashPassword } from '../Auth.utils';
import { ClsService } from 'nestjs-cls';
import { isDuplicateKeyError } from '@/utils/is-duplicate-key-error';

@Injectable()
export class AuthSignupService {
  /**
   * @param {ConfigService} configService - Config service
   * @param {EventEmitter2} eventEmitter - Event emitter
   * @param {TenantsManagerService} tenantsManager - Tenants manager
   * @param {typeof SystemUser} systemUserModel - System user model
   */
  constructor(
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly tenantsManager: TenantsManagerService,
    private readonly clsService: ClsService,

    @Inject(SystemUser.name)
    private readonly systemUserModel: typeof SystemUser,
  ) {}

  /**
   * Registers a new tenant with user from user input.
   * @param {AuthSignupDto} signupDTO
   */
  public async signUp(signupDTO: AuthSignupDto) {
    // Validates the signup disable restrictions.
    await this.validateSignupRestrictions(signupDTO.email);

    // Validates the given email uniqiness.
    await this.validateEmailUniqiness(signupDTO.email);

    const hashedPassword = await hashPassword(signupDTO.password);
    const signupConfirmation = this.configService.get('signupConfirmation');

    const verifyTokenCrypto = crypto.randomBytes(64).toString('hex');
    const verifiedEnabed = signupConfirmation.enabled ?? false;
    const verifyToken = verifiedEnabed ? verifyTokenCrypto : '';
    const verified = !verifiedEnabed;

    const inviteAcceptedAt = moment().format('YYYY-MM-DD');

    // Triggers signin up event.
    await this.eventEmitter.emitAsync(events.auth.signingUp, {
      signupDTO,
    } as IAuthSigningUpEventPayload);

    // The referral code is passed on in the signed-up event, never stored on
    // the user: the users table has no column for it.
    const { referralCode: _referralCode, ...userDTO } = signupDTO;

    const tenant = await this.tenantsManager.createTenant();
    let user: SystemUser;
    try {
      user = await this.systemUserModel.query().insert({
        ...userDTO,
        verifyToken,
        verified,
        active: true,
        password: hashedPassword,
        tenantId: tenant.id,
        inviteAcceptedAt,
      });
    } catch (error) {
      // Another sign-up or an invite created the account after the check above.
      if (isDuplicateKeyError(error)) {
        await this.tenantsManager.discardNewTenant(tenant.id);
        throw this.emailExistsError();
      }
      throw error;
    }
    // Set the user in the cls service.
    this.clsService.set('userId', user.id);
    this.clsService.set('organizationId', tenant.organizationId);

    // Triggers signed up event.
    await this.eventEmitter.emitAsync(events.auth.signUp, {
      signupDTO,
      tenant,
      user,
    } as IAuthSignedUpEventPayload);

    return {
      userId: user.id,
      tenantId: user.tenantId,
      organizationId: tenant.organizationId,
    };
  }

  /**
   * Validates email uniqiness on the storage.
   * @param {string} email - Email address
   */
  private async validateEmailUniqiness(email: string) {
    const isEmailExists = await this.systemUserModel.query().findOne({ email });

    if (isEmailExists) {
      throw this.emailExistsError();
    }
  }

  private emailExistsError() {
    return new ServiceError(
      ERRORS.EMAIL_EXISTS,
      'The given email address is already signed-up',
    );
  }

  /**
   * Validate sign-up disable restrictions.
   * @param {string} email - Signup email address
   */
  private async validateSignupRestrictions(email: string) {
    const signupRestrictions = this.configService.get('signupRestrictions');

    // Can't continue if the signup is not disabled.
    if (!signupRestrictions.disabled) return;

    // Validate the allowed email addresses and domains.
    if (
      !isEmpty(signupRestrictions.allowedEmails) ||
      !isEmpty(signupRestrictions.allowedDomains)
    ) {
      const emailDomain = email.split('@').pop();
      const isAllowedEmail =
        signupRestrictions.allowedEmails.indexOf(email) !== -1;

      const isAllowedDomain = signupRestrictions.allowedDomains.some(
        (domain) => emailDomain === domain,
      );
      if (!isAllowedEmail && !isAllowedDomain) {
        throw new ServiceError(
          ERRORS.SIGNUP_RESTRICTED_NOT_ALLOWED,
          'The given email address format is not allowed to signup.',
        );
      }
      // Throw error if the signup is disabled with no exceptions.
    } else {
      throw new ServiceError(
        ERRORS.SIGNUP_RESTRICTED,
        'The sign-up is disabled',
      );
    }
  }
}
