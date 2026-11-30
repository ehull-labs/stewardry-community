import {
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { ClsService } from 'nestjs-cls';
import { ApiKeyModel } from '../models/ApiKey.model';
import { TenantModel } from '@/modules/System/models/TenantModel';
import { SystemUser } from '@/modules/System/models/SystemUser';
import { UserTenant } from '@/modules/System/models/UserTenant.model';
import {
  getApiKeyLookupPrefix,
  hashApiKey,
  isDeactivated,
} from '../Auth.utils';
import {
  isPlainApiKey,
  PlanEntitlementsService,
} from '@/modules/PlanEntitlements/PlanEntitlements.service';
import { InstallationEntitlementService } from '@/modules/Marketplace/commands/InstallationEntitlement.service';
import { CLS_APP_ENTITLEMENT_EXEMPT } from '../api-key/AppEntitlementExempt.decorator';
import {
  CLS_API_KEY_ID,
  CLS_API_KEY_SCOPES,
  CLS_APP_INSTALLATION_ID,
  CLS_PLAIN_API_KEY_TENANT_ID,
} from '@/common/types/Scopes';

/**
 * How long a `lastUsedAt` stamp stays fresh. Nothing reads the column with a
 * finer precision than the api keys listing, so a coarse stamp is enough and
 * keeps a polling partner from turning a single row into a write hot spot.
 */
const LastUsedAtFreshnessMs = 60_000;

@Injectable()
export class AuthApiKeyAuthorizeService {
  private readonly logger = new Logger(AuthApiKeyAuthorizeService.name);

  /**
   * Last time each api key was stamped by this process, so the update is not
   * even attempted while the stored stamp is still fresh.
   */
  private readonly lastUsedAtStamps = new Map<number, number>();

  constructor(
    private readonly clsService: ClsService,

    @Inject(ApiKeyModel.name)
    private readonly apikeyModel: typeof ApiKeyModel,

    @Inject(TenantModel.name)
    private readonly tenantModel: typeof TenantModel,

    @Inject(SystemUser.name)
    private readonly systemUserModel: typeof SystemUser,

    @Inject(UserTenant.name)
    private readonly userTenantModel: typeof UserTenant,

    private readonly planEntitlements: PlanEntitlementsService,

    private readonly installationEntitlement: InstallationEntitlementService,
  ) {}

  /**
   * Authenticates using the given api key and resolves the principal behind it.
   * Returns the system user rather than a boolean so `request.user` is a real
   * principal carrying an id, which the authorization ability cache keys on.
   * @param {string} apiKey - The plaintext api key taken off the Authorization header.
   * @returns {Promise<SystemUser>} The system user owning the given api key.
   * @throws {UnauthorizedException} If the key is unknown, revoked, expired or orphaned.
   */
  async authorize(apiKey: string): Promise<SystemUser> {
    const apiKeyRecord = await this.findApiKeyRecord(apiKey);

    if (!apiKeyRecord) {
      throw new UnauthorizedException('The given API key is invalid.');
    }
    if (apiKeyRecord.revoked) {
      throw new UnauthorizedException('The given API key has been revoked.');
    }
    if (
      apiKeyRecord.expiresAt &&
      new Date(apiKeyRecord.expiresAt) < new Date()
    ) {
      throw new UnauthorizedException('The given API key has expired.');
    }
    const tenant = await this.tenantModel
      .query()
      .findById(apiKeyRecord.tenantId);

    if (!tenant) {
      throw new UnauthorizedException(
        'The organization of the given API key could not be found.',
      );
    }
    // A client's key lasts only as long as the organisation's plan includes
    // that client: a downgrade switches the desktop off at once, not when its
    // key expires.
    await this.planEntitlements.assertClientAllowed(
      tenant.id,
      apiKeyRecord.client,
    );
    // A plain key is API access: refused while the plan lacks `api`, and
    // working again the moment it's back. Nothing is revoked or deleted.
    await this.planEntitlements.assertApiAllowed(tenant.id, apiKeyRecord);
    // An app's key lasts only as long as the organisation may use the app,
    // checked on every request rather than only at install and launch. A
    // route marked `@AppEntitlementExempt` (an app reporting its own build)
    // still needs an active installation, but not the plan.
    if (apiKeyRecord.appInstallationId) {
      if (this.clsService.get(CLS_APP_ENTITLEMENT_EXEMPT)) {
        await this.installationEntitlement.assertActive(
          tenant.id,
          apiKeyRecord.appInstallationId,
        );
      } else {
        await this.installationEntitlement.assertAllowed(
          tenant.organizationId,
          tenant.id,
          apiKeyRecord.appInstallationId,
        );
      }
    }
    const user = await this.systemUserModel
      .query()
      .findById(apiKeyRecord.userId);

    // A key speaks for one person in one organisation, so it lasts only as
    // long as they are an active member of that organisation.
    const membership = await this.userTenantModel
      .query()
      .findOne({ userId: apiKeyRecord.userId, tenantId: tenant.id });

    if (
      !user ||
      isDeactivated(user) ||
      !membership ||
      isDeactivated(membership)
    ) {
      throw new UnauthorizedException(
        'The user of the given API key could not be found.',
      );
    }
    this.clsService.set('organizationId', tenant.organizationId);
    this.clsService.set('userId', user.id);
    this.clsService.set(CLS_API_KEY_ID, apiKeyRecord.id);
    // A null scope list is kept distinct from an empty one: null marks a key
    // that was never scoped (legacy keys, and the ones the webapp issues with
    // no scopes) and stays unrestricted, while an empty list is a deliberate
    // grant of nothing. `ScopeGuard` tells the two apart.
    this.clsService.set(CLS_API_KEY_SCOPES, apiKeyRecord.scopes ?? null);
    this.clsService.set(
      CLS_APP_INSTALLATION_ID,
      apiKeyRecord.appInstallationId ?? null,
    );
    // Only plain keys count against the plan's API rate limit.
    this.clsService.set(
      CLS_PLAIN_API_KEY_TENANT_ID,
      isPlainApiKey(apiKeyRecord) ? tenant.id : null,
    );
    this.touchLastUsedAt(apiKeyRecord.id);

    return user;
  }

  /**
   * Finds the api key record matching the given plaintext key.
   * Hashed keys are narrowed by their non-secret prefix then verified in
   * constant time; legacy plaintext rows are still matched directly so keys
   * issued before hashing keep working.
   * @param {string} apiKey - The plaintext api key.
   * @returns {Promise<ApiKeyModel | undefined>} The matching api key record, if any.
   */
  private async findApiKeyRecord(
    apiKey: string,
  ): Promise<ApiKeyModel | undefined> {
    const keyHash = hashApiKey(apiKey);
    const candidates = await this.apikeyModel
      .query()
      .where({ keyPrefix: getApiKeyLookupPrefix(apiKey) })
      .whereNotNull('keyHash');

    const hashedRecord = candidates.find((candidate) =>
      this.safeCompare(candidate.keyHash, keyHash),
    );
    if (hashedRecord) {
      return hashedRecord;
    }
    // Backward compatibility with keys issued before hashing was introduced.
    return this.apikeyModel
      .query()
      .findOne({ key: apiKey })
      .whereNull('keyHash');
  }

  /**
   * Compares two hex digests without leaking their difference through timing.
   * @param {string} left - The stored digest.
   * @param {string} right - The computed digest.
   * @returns {boolean} Whether both digests are identical.
   */
  private safeCompare(left: string, right: string): boolean {
    if (!left || !right) {
      return false;
    }
    const leftBuffer = Buffer.from(left, 'utf8');
    const rightBuffer = Buffer.from(right, 'utf8');

    // `timingSafeEqual` throws on mismatching lengths, which is itself a leak-free signal.
    if (leftBuffer.length !== rightBuffer.length) {
      return false;
    }
    return crypto.timingSafeEqual(leftBuffer, rightBuffer);
  }

  /**
   * Stamps the last usage of the given api key on a best-effort basis, the
   * request is never delayed or failed by it.
   * The write is throttled twice over: this process skips the query entirely
   * for a key it stamped within the freshness window, and the update itself
   * only matches a row whose stamp is genuinely stale, so neither a polling
   * partner nor a second server instance rewrites the same row per request.
   * @param {number} apiKeyId - The id of the authenticated api key.
   * @returns {void}
   */
  private touchLastUsedAt(apiKeyId: number): void {
    const now = Date.now();
    const stampedAt = this.lastUsedAtStamps.get(apiKeyId);

    if (stampedAt && now - stampedAt < LastUsedAtFreshnessMs) {
      return;
    }
    this.lastUsedAtStamps.set(apiKeyId, now);
    this.forgetStaleUsageStamps(now);

    const staleBefore = new Date(now - LastUsedAtFreshnessMs);

    this.apikeyModel
      .query()
      .findById(apiKeyId)
      .where((builder) => {
        builder.whereNull('lastUsedAt');
        builder.orWhere('lastUsedAt', '<', staleBefore);
      })
      .patch({ lastUsedAt: new Date(now) })
      .catch((error) => {
        this.logger.warn(
          `Could not stamp the last usage of the API key #${apiKeyId}: ${error?.message}`,
        );
      });
  }

  /**
   * Drops the usage stamps that are past their freshness window, so the map
   * cannot grow with every key the process ever authenticated.
   * @param {number} now - The current epoch milliseconds.
   * @returns {void}
   */
  private forgetStaleUsageStamps(now: number): void {
    for (const [keyId, stampedAt] of this.lastUsedAtStamps) {
      if (now - stampedAt >= LastUsedAtFreshnessMs) {
        this.lastUsedAtStamps.delete(keyId);
      }
    }
  }
}
