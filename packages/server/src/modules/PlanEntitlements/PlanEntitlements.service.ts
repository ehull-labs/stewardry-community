import {
  ForbiddenException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PlanSubscription } from '@/modules/Subscription/models/PlanSubscription';
import { Plan } from '@/modules/Subscription/models/Plan';
import { OrganizationPlanRecord } from '@/modules/System/models/OrganizationPlanRecord.model';
import { CacheInvalidationBus } from '@/modules/CacheInvalidation/CacheInvalidationBus.service';
import { RESTRICTIVE_DEFAULT_LIMITS } from '@/common/config/plan-entitlements';
import { ServiceError } from '@/modules/Items/ServiceError';

/** What a plan can unlock beyond the basics. */
export enum PlanFeature {
  Desktop = 'desktop',
  MultiCurrency = 'multi_currency',
  Inventory = 'inventory',
  Branches = 'branches',
  Warehouses = 'warehouses',
  BankFeeds = 'bank_feeds',
  /** The API through a person's own keys, and webhooks. */
  Api = 'api',
}

/** The parts of an API key that decide which plan feature governs it. */
export interface ApiKeyKind {
  client?: string | null;
  appInstallationId?: number | null;
}

/**
 * Whether a key is a plain one: made by a person under API keys, for no
 * first-party client and no marketplace app. Only plain keys need `api`;
 * desktop keys need `desktop`, and app keys their app's entitlement.
 */
export const isPlainApiKey = (key: ApiKeyKind | null | undefined): boolean =>
  !key?.client && !key?.appInstallationId;

/**
 * First-party clients that mint their own API keys, and the feature each
 * needs. A key marked with one of these stops working when the organisation's
 * plan no longer includes the feature.
 */
export const API_KEY_CLIENT_FEATURES: Readonly<Record<string, PlanFeature>> = {
  desktop: PlanFeature.Desktop,
};

export const API_KEY_CLIENTS = Object.keys(API_KEY_CLIENT_FEATURES);

export const PLAN_ENTITLEMENT_ERRORS = {
  DESKTOP_NOT_IN_PLAN: 'DESKTOP_NOT_IN_PLAN',
  PLAN_LIMIT_REACHED: 'PLAN_LIMIT_REACHED',
  FEATURE_NOT_IN_PLAN: 'FEATURE_NOT_IN_PLAN',
};

/** The subscription every organisation's plan lives on. */
const MAIN_SUBSCRIPTION = 'main';

/** The bus topic a forgotten plan is announced on. */
export const PLAN_ENTITLEMENTS_TOPIC = 'plan-entitlements';

/** Long enough to keep the system database off the hot path. */
const CACHE_TTL_MS = 60_000;

/** What an organisation's plan gives it, wherever that was read from. */
export interface Entitlements {
  /** `record` when the billing service set it, `subscription` otherwise. */
  source: 'record' | 'subscription' | 'none';
  planCode: string | null;
  features: string[];
  /**
   * Named limits; a name that isn't here is unlimited. Without a record these
   * are the configured defaults (`PLAN_DEFAULT_LIMITS`).
   */
  limits: Record<string, number>;
  /** Roles, by id or slug, whose members don't count towards `members`. */
  uncountedRoles: Array<number | string>;
}

const NO_ENTITLEMENTS: Entitlements = {
  source: 'none',
  planCode: null,
  features: [],
  limits: {},
  uncountedRoles: [],
};

/**
 * Answers whether an organisation's plan includes a feature, and how far its
 * limits go.
 *
 * Enforced only when `PLAN_ENTITLEMENTS_ENFORCED` is on. Off, every
 * organisation has every feature: a self-hosted instance with no billing
 * behaves exactly as before, and the hosted service can put its organisations
 * on plans before switching enforcement on.
 *
 * The plan comes from the organisation's plan record, which an external
 * billing service sets. Without a record, features come from the
 * organisation's active `main` subscription, and neither, or a subscription
 * that has ended, includes none; limits are then the configured defaults
 * (`PLAN_DEFAULT_LIMITS`, strict when unset), so a missing record never means
 * unlimited.
 *
 * Cached per process for a minute; `forget` clears every process's copy.
 */
@Injectable()
export class PlanEntitlementsService {
  private readonly logger = new Logger(PlanEntitlementsService.name);
  private readonly cache = new Map<
    number,
    { entitlements: Entitlements; at: number }
  >();

  constructor(
    private readonly configService: ConfigService,
    @Inject(PlanSubscription.name)
    private readonly planSubscriptionModel: typeof PlanSubscription,
    @Inject(OrganizationPlanRecord.name)
    private readonly planRecordModel: typeof OrganizationPlanRecord,
    @Optional() private readonly bus?: CacheInvalidationBus,
  ) {
    this.bus?.on(PLAN_ENTITLEMENTS_TOPIC, (tenantId) =>
      this.cache.delete(Number(tenantId)),
    );
    if (
      this.configService.get<boolean>('planEntitlements.defaultLimitsInvalid')
    ) {
      this.logger.warn(
        'PLAN_DEFAULT_LIMITS is not a JSON object of whole numbers, so the ' +
          'strict default limits apply to organisations with no plan record.',
      );
    }
  }

  public enforced(): boolean {
    return (
      this.configService.get<boolean>('planEntitlements.enforced') === true
    );
  }

  /** What the organisation's plan gives it right now. */
  public async entitlements(tenantId: number): Promise<Entitlements> {
    const cached = this.cache.get(tenantId);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      return cached.entitlements;
    }
    const entitlements =
      (await this.fromRecord(tenantId)) ??
      (await this.fromSubscription(tenantId));
    this.cache.set(tenantId, { entitlements, at: Date.now() });
    return entitlements;
  }

  /** The billing service's plan record, or null when it never set one. */
  public async currentRecord(
    tenantId: number,
  ): Promise<OrganizationPlanRecord | null> {
    return (await this.planRecordModel.query().findOne({ tenantId })) ?? null;
  }

  /**
   * A named limit of the organisation's plan, or null when it has none.
   * Answers regardless of enforcement; callers decide what to do with it.
   */
  public async limit(tenantId: number, name: string): Promise<number | null> {
    const { limits } = await this.entitlements(tenantId);
    const value = limits[name];
    return typeof value === 'number' ? value : null;
  }

  /**
   * Forgets a cached plan, in this process and every other one, after the
   * organisation's plan changes.
   */
  public forget(tenantId: number): void {
    this.cache.delete(tenantId);
    this.bus?.publish(PLAN_ENTITLEMENTS_TOPIC, String(tenantId));
  }

  /** The limits of an organisation with no plan record. */
  private defaultLimits(): Record<string, number> {
    return {
      ...(this.configService.get<Record<string, number>>(
        'planEntitlements.defaultLimits',
      ) ?? RESTRICTIVE_DEFAULT_LIMITS),
    };
  }

  public async tenantHas(
    tenantId: number,
    feature: PlanFeature,
  ): Promise<boolean> {
    if (!this.enforced()) {
      return true;
    }
    const { features } = await this.entitlements(tenantId);
    return features.includes(feature);
  }

  private async fromRecord(tenantId: number): Promise<Entitlements | null> {
    const record = await this.currentRecord(tenantId);
    if (!record) {
      return null;
    }
    return {
      source: 'record',
      planCode: record.planCode,
      features: record.features ?? [],
      limits: record.limits ?? {},
      uncountedRoles: record.uncountedRoles ?? [],
    };
  }

  private async fromSubscription(tenantId: number): Promise<Entitlements> {
    const subscription = await this.planSubscriptionModel
      .query()
      .findOne({ tenantId, slug: MAIN_SUBSCRIPTION })
      .withGraphFetched('plan');

    const plan =
      subscription && subscription.active()
        ? (((subscription as any).plan as Plan | undefined) ?? null)
        : null;
    if (!plan) {
      return { ...NO_ENTITLEMENTS, limits: this.defaultLimits() };
    }
    return {
      ...NO_ENTITLEMENTS,
      source: 'subscription',
      planCode: plan.slug,
      features: Array.isArray(plan.features) ? plan.features : [],
      limits: this.defaultLimits(),
    };
  }

  /**
   * Refuses a plain API key, or a webhook, when the organisation's plan
   * doesn't include `api`. Keys for a client or an app are never refused here.
   * @param {number} tenantId - The organisation.
   * @param {ApiKeyKind} key - The key's client and app installation, if any.
   * @throws {ServiceError} FEATURE_NOT_IN_PLAN with `{ feature: 'api' }`
   */
  public async assertApiAllowed(
    tenantId: number,
    key: ApiKeyKind | null | undefined,
  ): Promise<void> {
    if (!isPlainApiKey(key)) {
      return;
    }
    if (await this.tenantHas(tenantId, PlanFeature.Api)) {
      return;
    }
    throw new ServiceError(
      PLAN_ENTITLEMENT_ERRORS.FEATURE_NOT_IN_PLAN,
      "This organisation's plan doesn't include API access. Move the organisation to a plan that includes it to use API keys and webhooks.",
      { feature: PlanFeature.Api },
      HttpStatus.FORBIDDEN,
    );
  }

  /**
   * Refuses when the organisation's plan doesn't include the client a key is
   * for. Keys for no client are never refused here.
   * @param {number} tenantId - The organisation.
   * @param {string | null | undefined} client - The key's client, e.g. `desktop`.
   * @throws {ForbiddenException} DESKTOP_NOT_IN_PLAN
   */
  public async assertClientAllowed(
    tenantId: number,
    client: string | null | undefined,
  ): Promise<void> {
    const feature = client ? API_KEY_CLIENT_FEATURES[client] : undefined;
    if (!feature) {
      return;
    }
    if (await this.tenantHas(tenantId, feature)) {
      return;
    }
    throw new ForbiddenException(
      "This organisation's plan doesn't include the desktop app. Move the organisation to a plan that includes it to use the desktop app.",
      PLAN_ENTITLEMENT_ERRORS.DESKTOP_NOT_IN_PLAN,
    );
  }
}
