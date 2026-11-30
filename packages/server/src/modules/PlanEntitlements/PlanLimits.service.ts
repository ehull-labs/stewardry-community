import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { Knex } from 'knex';
import { ServiceError } from '@/modules/Items/ServiceError';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import {
  PLAN_ENTITLEMENT_ERRORS,
  PlanEntitlementsService,
  PlanFeature,
} from './PlanEntitlements.service';
import {
  PLAN_USAGE_COUNTERS,
  PlanUsageCounter,
  PlanUsageService,
} from './PlanUsage.service';

/** The tenant table holding one row per counter, locked while counting. */
const LOCK_TABLE = 'plan_limit_locks';

export const ROLE_NOT_EDITABLE_ON_PLAN = 'ROLE_NOT_EDITABLE_ON_PLAN';

/** What a new document may be tagged with. */
interface TaggedDocumentDTO {
  branchId?: number | null;
  warehouseId?: number | null;
  entries?: Array<{ branchId?: number | null; warehouseId?: number | null }>;
}

/**
 * Applies an organisation's plan to new work: creating past a limit, or using
 * a feature the plan leaves out. Only starting something is refused. Reading
 * and editing what already exists never comes through here, so an
 * organisation left over a limit or without a feature by a plan change keeps
 * all of its records.
 *
 * Nothing is refused unless `PLAN_ENTITLEMENTS_ENFORCED` is on. With it on, an
 * organisation without a plan record is held to the default limits and the
 * features of its subscription, if any (see `PlanEntitlementsService`).
 */
@Injectable()
export class PlanLimitsService {
  private readonly logger = new Logger(PlanLimitsService.name);

  constructor(
    private readonly planEntitlements: PlanEntitlementsService,
    private readonly planUsage: PlanUsageService,
    private readonly tenancyContext: TenancyContext,
  ) {}

  /**
   * Refuses when one more of the counted thing would pass the plan's limit.
   * @throws {ServiceError} PLAN_LIMIT_REACHED
   */
  public async assertCanCreate(
    limit: PlanUsageCounter,
    trx?: Knex.Transaction,
  ): Promise<void> {
    const max = await this.enforcedLimit(limit);
    if (max === null) {
      return;
    }
    if (trx) {
      await this.lockCounter(limit, trx);
    }
    const used = await this.planUsage.count(limit, new Date(), trx);
    this.assertWithin(limit, max, used);
  }

  /**
   * Holds the counter's row until the transaction ends, so two creates at the
   * same moment count one after the other instead of both seeing room for
   * one more. A database not yet migrated to have the table counts unlocked.
   */
  private async lockCounter(
    limit: PlanUsageCounter,
    trx: Knex.Transaction,
  ): Promise<void> {
    try {
      await trx(LOCK_TABLE).insert({ name: limit }).onConflict('name').ignore();
      await trx(LOCK_TABLE).where({ name: limit }).forUpdate().first();
    } catch (error) {
      if (error?.code !== 'ER_NO_SUCH_TABLE') {
        throw error;
      }
      this.logger.warn(
        `The ${LOCK_TABLE} table is missing; run the tenant migrations.`,
      );
    }
  }

  /** Whether the plan includes the feature; always true with enforcement off. */
  public async hasFeature(feature: PlanFeature): Promise<boolean> {
    if (!this.planEntitlements.enforced()) {
      return true;
    }
    const tenant = await this.tenancyContext.getTenant();
    const { features } = await this.planEntitlements.entitlements(tenant.id);
    return features.includes(feature);
  }

  /**
   * Refuses when the plan leaves out the feature.
   * @throws {ServiceError} FEATURE_NOT_IN_PLAN
   */
  public async assertFeature(feature: PlanFeature): Promise<void> {
    if (!(await this.hasFeature(feature))) {
      throw new ServiceError(
        PLAN_ENTITLEMENT_ERRORS.FEATURE_NOT_IN_PLAN,
        "This organisation's plan doesn't include this feature.",
        { feature },
        HttpStatus.FORBIDDEN,
      );
    }
  }

  /**
   * Refuses a currency other than the organisation's base currency when the
   * plan record leaves out multi-currency.
   * @throws {ServiceError} FEATURE_NOT_IN_PLAN
   */
  public async assertCurrencyAllowed(
    currencyCode: string | null | undefined,
  ): Promise<void> {
    if (!currencyCode || !this.planEntitlements.enforced()) {
      return;
    }
    const metadata = await this.tenancyContext.getTenantMetadata();
    if (currencyCode !== metadata?.baseCurrency) {
      await this.assertFeature(PlanFeature.MultiCurrency);
    }
  }

  /**
   * Refuses a new document for a customer or vendor dealing in a currency other
   * than the base currency, when the plan leaves out multi-currency.
   * @throws {ServiceError} FEATURE_NOT_IN_PLAN
   */
  public async assertContactCurrencyAllowed(
    contactId: number | null | undefined,
    trx?: Knex.Transaction,
  ): Promise<void> {
    if (!contactId || !this.planEntitlements.enforced()) {
      return;
    }
    await this.assertCurrencyAllowed(
      await this.planUsage.contactCurrency(contactId, trx),
    );
  }

  /**
   * Refuses a new document tagged with a branch or warehouse when the plan
   * leaves that feature out. Existing documents keep their tags.
   * @throws {ServiceError} FEATURE_NOT_IN_PLAN
   */
  public async assertNewDocumentTags(dto: TaggedDocumentDTO): Promise<void> {
    if (!dto || !this.planEntitlements.enforced()) {
      return;
    }
    const entries = Array.isArray(dto.entries) ? dto.entries : [];
    if (dto.branchId || entries.some((entry) => entry?.branchId)) {
      await this.assertFeature(PlanFeature.Branches);
    }
    if (dto.warehouseId || entries.some((entry) => entry?.warehouseId)) {
      await this.assertFeature(PlanFeature.Warehouses);
    }
  }

  /**
   * Refuses editing a role whose members the plan doesn't count, or anyone
   * could give such a role full permissions and add members for free.
   * @throws {ServiceError} ROLE_NOT_EDITABLE_ON_PLAN
   */
  public async assertRoleEditable(roleId: number): Promise<void> {
    if (!this.planEntitlements.enforced()) {
      return;
    }
    if (!(await this.planUsage.roleCounts(roleId))) {
      throw new ServiceError(
        ROLE_NOT_EDITABLE_ON_PLAN,
        "This role is provided by the organisation's plan and can't be changed.",
        { roleId },
        HttpStatus.FORBIDDEN,
      );
    }
  }

  /**
   * Refuses taking on a member of the given role past the limit. Pending
   * invites hold their place, or invites could be sent past the limit and only
   * fail when accepted.
   * @throws {ServiceError} PLAN_LIMIT_REACHED
   */
  public async assertCanAddMember(roleId: number): Promise<void> {
    const max = await this.enforcedLimit(PLAN_USAGE_COUNTERS.Members);
    if (max === null || !(await this.planUsage.roleCounts(roleId))) {
      return;
    }
    const [joined, pending] = await Promise.all([
      this.planUsage.count(PLAN_USAGE_COUNTERS.Members),
      this.planUsage.countPendingMembers(),
    ]);
    this.assertWithin(PLAN_USAGE_COUNTERS.Members, max, joined + pending);
  }

  /**
   * Refuses moving a member from a role that doesn't count to one that does,
   * past the limit.
   * @throws {ServiceError} PLAN_LIMIT_REACHED
   */
  public async assertCanChangeRole(
    fromRoleId: number,
    toRoleId: number,
  ): Promise<void> {
    if (
      !toRoleId ||
      fromRoleId === toRoleId ||
      !this.planEntitlements.enforced()
    ) {
      return;
    }
    if (await this.planUsage.roleCounts(fromRoleId)) {
      return;
    }
    await this.assertCanAddMember(toRoleId);
  }

  /**
   * Refuses accepting an invite when joined members already fill the limit,
   * which only happens if the limit fell after the invite went out. Other
   * pending invites don't stand in the way: the first to accept gets the place.
   * @throws {ServiceError} PLAN_LIMIT_REACHED
   */
  public async assertCanAcceptInvite(systemUserId: number): Promise<void> {
    const max = await this.enforcedLimit(PLAN_USAGE_COUNTERS.Members);
    if (max === null) {
      return;
    }
    const roleId = await this.planUsage.memberRoleId(systemUserId);
    if (roleId !== null && !(await this.planUsage.roleCounts(roleId))) {
      return;
    }
    const joined = await this.planUsage.count(PLAN_USAGE_COUNTERS.Members);
    this.assertWithin(PLAN_USAGE_COUNTERS.Members, max, joined);
  }

  /** The limit to hold the organisation to, or null when there is none. */
  private async enforcedLimit(limit: PlanUsageCounter): Promise<number | null> {
    if (!this.planEntitlements.enforced()) {
      return null;
    }
    const tenant = await this.tenancyContext.getTenant();
    return this.planEntitlements.limit(tenant.id, limit);
  }

  private assertWithin(limit: PlanUsageCounter, max: number, used: number) {
    if (used >= max) {
      throw new ServiceError(
        PLAN_ENTITLEMENT_ERRORS.PLAN_LIMIT_REACHED,
        'This organisation has reached a limit of its plan.',
        { limit, max, used },
        HttpStatus.FORBIDDEN,
      );
    }
  }
}
