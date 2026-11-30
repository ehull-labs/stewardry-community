import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { InjectThrottlerStorage, ThrottlerStorage } from '@nestjs/throttler';
import { CLS_PLAIN_API_KEY_TENANT_ID } from '@/common/types/Scopes';
import { PlanEntitlementsService } from '@/modules/PlanEntitlements/PlanEntitlements.service';

/** The plan limit read, in requests per minute. */
export const API_REQUESTS_PER_MINUTE = 'api_requests_per_minute';

/** The throttler name, and the prefix of its storage keys. */
export const API_PLAN_THROTTLER = 'api-plan';

const WINDOW_MS = 60_000;

/**
 * The plan's API rate limit: requests made with a plain API key share one
 * budget per organisation, `api_requests_per_minute` from its plan. Past it,
 * 429 with `Retry-After` (seconds).
 *
 * Runs after authentication, which is what says whether a request came with a
 * plain key (`CLS_PLAIN_API_KEY_TENANT_ID`). Web app sessions, desktop keys and
 * app keys are never counted. No limit in the plan, or enforcement off, means
 * nothing beyond the global throttle. Counts live in the same storage as the
 * other throttlers (Redis outside tests), so every server shares them.
 */
@Injectable()
export class ApiPlanRateLimitGuard implements CanActivate {
  constructor(
    private readonly cls: ClsService,
    private readonly planEntitlements: PlanEntitlementsService,
    @InjectThrottlerStorage() private readonly storage: ThrottlerStorage,
  ) {}

  /** The organisation's per-minute budget, or null for none. */
  public async limitFor(tenantId: number): Promise<number | null> {
    if (!this.planEntitlements.enforced()) return null;
    const limit = await this.planEntitlements.limit(
      tenantId,
      API_REQUESTS_PER_MINUTE,
    );
    return limit !== null && limit >= 0 ? Math.floor(limit) : null;
  }

  /** The storage key all of an organisation's plain keys count against. */
  public static trackerFor(tenantId: number): string {
    return `${API_PLAN_THROTTLER}:tenant:${tenantId}`;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!this.cls.isActive()) return true;
    const tenantId = this.cls.get<number | null>(CLS_PLAIN_API_KEY_TENANT_ID);
    if (!tenantId) return true;

    const limit = await this.limitFor(tenantId);
    if (limit === null) return true;

    const { totalHits, timeToExpire, isBlocked, timeToBlockExpire } =
      await this.storage.increment(
        ApiPlanRateLimitGuard.trackerFor(tenantId),
        WINDOW_MS,
        limit,
        WINDOW_MS,
        API_PLAN_THROTTLER,
      );
    if (!isBlocked && totalHits <= limit) return true;

    const retryAfter = Math.max(
      1,
      Math.ceil(isBlocked ? timeToBlockExpire : timeToExpire),
    );
    context.switchToHttp().getResponse()?.header?.('Retry-After', retryAfter);
    throw new HttpException(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        error: 'API_RATE_LIMITED',
        message: `This organisation's plan allows ${limit} API requests a minute. Try again in ${retryAfter} seconds.`,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
