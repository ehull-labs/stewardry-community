import { ClsService } from 'nestjs-cls';
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { SystemUser } from '@/modules/System/models/SystemUser';
import { TenantModel } from '@/modules/System/models/TenantModel';
import { UserTenant } from '@/modules/System/models/UserTenant.model';
import { ModelObject } from 'objection';
import { JwtPayload } from '../Auth.interfaces';
import { JWT_AUDIENCE, JWT_ISSUER } from '../Auth.constants';
import { InvalidEmailPasswordException } from '../exceptions/InvalidEmailPassword.exception';
import { UserNotFoundException } from '../exceptions/UserNotFound.exception';
import { isDeactivated } from '../Auth.utils';
import { OrganizationArchiveService } from '@/modules/OrganizationArchive/OrganizationArchive.service';

@Injectable()
export class AuthSigninService {
  constructor(
    @Inject(SystemUser.name)
    private readonly systemUserModel: typeof SystemUser,

    @Inject(TenantModel.name)
    private readonly tenantModel: typeof TenantModel,

    @Inject(UserTenant.name)
    private readonly userTenantModel: typeof UserTenant,

    private readonly jwtService: JwtService,
    private readonly clsService: ClsService,
    private readonly organizationArchive: OrganizationArchiveService,
  ) {}

  /**
   * Validates the given email and password.
   * @param {string} email - Signin email address.
   * @param {string} password - Signin password.
   * @returns {Promise<ModelObject<SystemUser>>}
   */
  async signin(
    email: string,
    password: string,
  ): Promise<ModelObject<SystemUser>> {
    let user: SystemUser;

    try {
      user = await this.systemUserModel
        .query()
        .findOne({ email })
        .throwIfNotFound();
    } catch {
      throw new InvalidEmailPasswordException(email);
    }
    if (!(await user.checkPassword(password)) || isDeactivated(user)) {
      throw new InvalidEmailPasswordException(email);
    }
    return user;
  }

  /**
   * Verifies the given jwt payload.
   * @param {JwtPayload} payload
   * @returns {Promise<any>}
   */
  async verifyPayload(payload: JwtPayload): Promise<any> {
    // passport-jwt already checks these; checked again so identity is never
    // resolved from a token minted for something else.
    if (payload.iss !== JWT_ISSUER || payload.aud !== JWT_AUDIENCE) {
      throw new UnauthorizedException('Invalid token claims.');
    }
    const userId = Number(payload.sub);
    if (!Number.isInteger(userId) || userId <= 0) {
      throw new UnauthorizedException('Invalid token claims.');
    }
    let user: SystemUser;

    try {
      user = await this.systemUserModel
        .query()
        .findOne({ id: userId })
        .throwIfNotFound();

      // A session lasts only as long as the account is active.
      if (isDeactivated(user)) {
        throw new UserNotFoundException(String(payload.sub));
      }
      this.clsService.set('userId', user.id);
    } catch {
      throw new UserNotFoundException(String(payload.sub));
    }
    return payload;
  }

  /**
   * Resolves which tenant a user should sign in to:
   *  1. Their explicit default workspace (`defaultTenantId`).
   *  2. Their initial/legacy workspace (`tenantId`).
   *  3. The first active workspace they have an active membership in.
   * Returns null when the user has no active workspace available.
   */
  async resolveSigninTenant(user: SystemUser): Promise<TenantModel | null> {
    if (user.defaultTenantId) {
      const tenant = await this.tryGetActiveTenantForUser(
        user.id,
        user.defaultTenantId,
      );
      if (tenant) return tenant;
    }
    if (user.tenantId) {
      const tenant = await this.tryGetActiveTenantForUser(
        user.id,
        user.tenantId,
      );
      if (tenant) return tenant;
    }
    const memberships = await this.userTenantModel
      .query()
      .where({ userId: user.id, active: true })
      .withGraphFetched('tenant')
      .orderBy('id', 'asc');

    const active = memberships.find((m) => m.tenant?.isActive);
    return active?.tenant ?? null;
  }

  /**
   * Readies the organisation a user is signing in to, restoring it if it was
   * archived. Called once the user has passed every factor, as a restore is
   * real work and must not be there for the asking.
   */
  async prepareSigninTenant(tenant: TenantModel): Promise<void> {
    await this.organizationArchive.ensureAvailable(tenant.organizationId);
  }

  /**
   * Returns the tenant only when the user is an active member and the tenant is active.
   */
  private async tryGetActiveTenantForUser(
    userId: number,
    tenantId: number,
  ): Promise<TenantModel | null> {
    const membership = await this.userTenantModel
      .query()
      .where({ userId, tenantId, active: true })
      .withGraphFetched('tenant')
      .first();

    if (!membership?.tenant?.isActive) return null;
    return membership.tenant;
  }

  /**
   *
   * @param {SystemUser} user
   * @returns {string}
   */
  signToken(user: SystemUser): string {
    // The subject is the user id: an email can change hands, an id cannot.
    const payload = {
      sub: String(user.id),
    };
    return this.jwtService.sign(payload, {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
  }
}
