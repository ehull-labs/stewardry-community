import * as crypto from 'crypto';
import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClsService } from 'nestjs-cls';
import { TenantModel } from '@/modules/System/models/TenantModel';
import { UserTenant } from '@/modules/System/models/UserTenant.model';
import { TENANT_MODELS_INIT } from '@/modules/Tenancy/TenantModelsInitialize.module';

/** The route parameter every billing-service route is keyed by. */
export const BILLING_SERVICE_ORG_PARAM = 'organizationId';

/**
 * Lets the external billing service in, and nothing else.
 *
 * The billing-service controller is a `@PublicRoute()`, so the global JWT,
 * tenancy and model-initialisation guards all stand aside and this guard does
 * their job for it:
 *
 * 1. `Authorization: Bearer <token>` must equal `BILLING_SERVICE_TOKEN`,
 *    compared in constant time. With no token configured, nothing gets in.
 * 2. `:organizationId` must name an existing organisation (404 otherwise).
 * 3. The request then acts as that organisation's owner, so the existing
 *    services that read the current user and tenant work unchanged.
 *
 * The token is honoured only here. Anywhere else it is just an unrecognised
 * bearer token, which the JWT guard refuses with 401.
 *
 * To add a route for the billing service, put it on a controller that carries
 * `@PublicRoute()` and `@UseGuards(BillingServiceTokenGuard)` under
 * `billing-service/organizations/:organizationId`.
 */
@Injectable()
export class BillingServiceTokenGuard implements CanActivate {
  private readonly logger = new Logger(BillingServiceTokenGuard.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly cls: ClsService,
    @Inject(TenantModel.name)
    private readonly tenantModel: typeof TenantModel,
    @Inject(UserTenant.name)
    private readonly userTenantModel: typeof UserTenant,
    @Inject(TENANT_MODELS_INIT)
    private readonly tenantModelsInit: () => Promise<boolean>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const expected = this.configService.get<string>('billingService.token');
    const presented = bearerToken(request.headers?.authorization);

    if (!expected || !presented || !safeCompare(presented, expected)) {
      throw new UnauthorizedException();
    }
    const organizationId = request.params?.[BILLING_SERVICE_ORG_PARAM];
    const tenant = organizationId
      ? await this.tenantModel.query().findOne({ organizationId })
      : undefined;

    if (!tenant) {
      throw new NotFoundException('The organisation was not found.');
    }
    const owner = await this.userTenantModel
      .query()
      .findOne({ tenantId: tenant.id, role: 'owner' });

    this.cls.set('organizationId', tenant.organizationId);
    this.cls.set('userId', owner?.userId);

    // The organisation's database may not exist yet (it is built after
    // sign-up), and plan routes work without it, so a failure here is logged
    // rather than refused. Routes that need the database fail on their own.
    try {
      await this.tenantModelsInit();
    } catch (error) {
      this.logger.warn(
        `Tenant models not initialised for ${tenant.organizationId}: ${
          error instanceof Error ? error.message : error
        }`,
      );
    }
    return true;
  }
}

/**
 * The token check alone, for routes that span organisations and so have none
 * to resolve. Sets no organisation or user: such a route reads the system
 * database only.
 */
@Injectable()
export class BillingServiceAccountTokenGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const expected = this.configService.get<string>('billingService.token');
    const presented = bearerToken(request.headers?.authorization);

    if (!expected || !presented || !safeCompare(presented, expected)) {
      throw new UnauthorizedException();
    }
    return true;
  }
}

const bearerToken = (header: unknown): string | null => {
  if (typeof header !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
};

/** Constant-time comparison that also hides the expected length. */
const safeCompare = (left: string, right: string): boolean => {
  const a = crypto.createHash('sha256').update(left, 'utf8').digest();
  const b = crypto.createHash('sha256').update(right, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
};
