import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { Knex } from 'knex';
import { ApiKeyModel } from '../models/ApiKey.model';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { AuthApiKeyPrefix } from '../Auth.constants';
import { getApiKeyLookupPrefix, hashApiKey } from '../Auth.utils';
import { findUnknownScopes } from '@/common/types/Scopes';
import { PlanEntitlementsService } from '@/modules/PlanEntitlements/PlanEntitlements.service';

export interface GenerateApiKeyOptions {
  scopes?: string[] | null;
  appInstallationId?: number;
  expiresAt?: Date;
  /**
   * The first-party client asking for the key, e.g. `desktop`. Refused when
   * the organisation's plan doesn't include that client.
   */
  client?: string | null;
}

@Injectable()
export class GenerateApiKey {
  constructor(
    private readonly tenancyContext: TenancyContext,
    @Inject(ApiKeyModel.name)
    private readonly apiKeyModel: typeof ApiKeyModel,
    private readonly planEntitlements?: PlanEntitlementsService,
  ) {}

  /**
   * Generates a new secure API key for the current tenant and system user.
   * Only the sha256 digest and the non-secret lookup prefix are persisted, so the
   * returned plaintext key is the single opportunity to read it.
   * @param {string} name - Optional name for the API key.
   * @param {GenerateApiKeyOptions} options - Optional scopes, owning app installation and expiry.
   * @returns {Promise<{ key: string; id: number }>} The generated API key and its database id.
   */
  async generate(
    name?: string,
    options?: GenerateApiKeyOptions,
  ): Promise<{ key: string; id: number }> {
    const tenant = await this.tenancyContext.getTenant();
    const user = await this.tenancyContext.getSystemUser();
    if (options?.client) {
      await this.planEntitlements.assertClientAllowed(
        tenant.id,
        options.client,
      );
    }
    // A plain key (no client, no app) is API access, which is a plan feature.
    await this.planEntitlements?.assertApiAllowed(tenant.id, options);
    return this.generateFor(tenant.id, user.id, name, options);
  }

  /**
   * Generates an API key for an explicit tenant and user, for platform jobs
   * acting outside that tenant's request: a marketplace admin re-sending an
   * app installation's key mints it as the user who installed the app, in
   * the installation's own tenant.
   * @param {number} tenantId - The tenant the key belongs to.
   * @param {number} userId - The system user the key acts as.
   * @param {string} name - Optional name for the API key.
   * @param {GenerateApiKeyOptions} options - Optional scopes, owning app installation and expiry.
   * @returns {Promise<{ key: string; id: number }>} The generated API key and its database id.
   */
  async generateFor(
    tenantId: number,
    userId: number,
    name?: string,
    options?: GenerateApiKeyOptions,
  ): Promise<{ key: string; id: number }> {
    const scopes = options?.scopes ?? null;

    if (scopes) {
      const unknownScopes = findUnknownScopes(scopes);

      if (unknownScopes.length > 0) {
        throw new BadRequestException(
          `Unknown API scopes: ${unknownScopes.join(', ')}.`,
        );
      }
    }
    // Generate a secure random API key.
    const key = `${AuthApiKeyPrefix}${crypto.randomBytes(48).toString('hex')}`;

    // Save the API key digest to the database, the plaintext key is never stored.
    const apiKeyRecord = await this.apiKeyModel.query().insert({
      key: null,
      keyHash: hashApiKey(key),
      keyPrefix: getApiKeyLookupPrefix(key),
      name,
      scopes,
      appInstallationId: options?.appInstallationId ?? null,
      client: options?.client ?? null,
      tenantId,
      userId,
      createdAt: new Date(),
      expiresAt: options?.expiresAt ?? null,
      revokedAt: null,
    });
    // Return the plaintext key (not the full record for security), it cannot be read again.
    return { key, id: apiKeyRecord.id };
  }

  /**
   * Rotates an API key: mints a successor carrying the same name and scopes,
   * and puts the outgoing key on a countdown rather than killing it outright.
   *
   * The countdown is the key's own `expiresAt`, not a new mechanism — the
   * authorization service already refuses an expired key, so reusing it means
   * the grace window is enforced by the same check that would have to be
   * correct anyway. Without a window, rotating a partner credential is a hard
   * cutover: the old key dies the instant the new one is issued, and every
   * request in flight fails.
   *
   * @param {number} apiKeyId - The id of the key to rotate.
   * @param {number} graceDays - Days the outgoing key keeps working.
   * @returns {Promise<{ key: string; id: number; previousKeyExpiresAt: Date }>}
   */
  async rotate(
    apiKeyId: number,
    graceDays = 7,
  ): Promise<{ key: string; id: number; previousKeyExpiresAt: Date }> {
    const tenant = await this.tenancyContext.getTenant();

    const existing = await this.apiKeyModel
      .query()
      .modify('notRevoked')
      .findOne({ id: apiKeyId, tenantId: tenant.id });

    if (!existing) {
      throw new NotFoundException('API key not found.');
    }
    const successor = await this.generate(existing.name, {
      scopes: existing.scopes ?? null,
      appInstallationId: existing.appInstallationId ?? null,
      // A rotated desktop key is still a desktop key.
      client: existing.client ?? null,
    });
    const previousKeyExpiresAt = new Date(
      Date.now() + graceDays * 24 * 60 * 60 * 1000,
    );
    // Never extend a key that already expires sooner than the grace window —
    // rotating must not be a way to quietly lengthen a credential's life.
    const alreadyExpiresSooner =
      existing.expiresAt && new Date(existing.expiresAt) < previousKeyExpiresAt;

    if (!alreadyExpiresSooner) {
      await this.apiKeyModel
        .query()
        .findById(apiKeyId)
        .patch({ expiresAt: previousKeyExpiresAt });
    }
    return {
      ...successor,
      previousKeyExpiresAt: alreadyExpiresSooner
        ? new Date(existing.expiresAt!)
        : previousKeyExpiresAt,
    };
  }

  /**
   * Revokes an API key by setting its revokedAt timestamp.
   * @param {number} apiKeyId - The id of the API key to revoke.
   * @returns {Promise<{ id: number; revoked: boolean }>} The id of the revoked API key and a revoked flag.
   */
  async revoke(apiKeyId: number): Promise<{ id: number; revoked: boolean }> {
    const tenant = await this.tenancyContext.getTenant();

    const affected = await this.apiKeyModel
      .query()
      .where({ id: apiKeyId, tenantId: tenant.id })
      .patch({ revokedAt: new Date() });

    if (affected === 0) {
      throw new NotFoundException('API key not found.');
    }
    return { id: apiKeyId, revoked: true };
  }

  /**
   * Revokes some of one user's keys for a first-party client, such as the
   * desktop key a new sign-in on the same device replaces. Ids that are not
   * that user's keys for that client in that tenant are left alone.
   * @returns {Promise<number>} How many keys were revoked.
   */
  async revokeClientKeys(
    tenantId: number,
    userId: number,
    client: string,
    apiKeyIds: number[],
  ): Promise<number> {
    if (apiKeyIds.length === 0) return 0;
    return this.apiKeyModel
      .query()
      .whereIn('id', apiKeyIds)
      .where({ tenantId, userId, client })
      .whereNull('revokedAt')
      .patch({ revokedAt: new Date() });
  }

  /**
   * Revokes every still-active API key issued to the given app installation.
   * Called when a marketplace app is uninstalled, so its credentials die with it.
   * The owning tenant is taken explicitly rather than read from the request
   * context, which the workspace teardown path no longer has, and it scopes the
   * revocation so an installation id belonging to another organization can
   * never reach that organization's live keys.
   * @param {number} appInstallationId - The id of the app installation.
   * @param {number} tenantId - The id of the tenant owning the app installation.
   * @returns {Promise<number>} The count of the revoked API keys.
   */
  async revokeByInstallation(
    appInstallationId: number,
    tenantId: number,
  ): Promise<number> {
    return this.apiKeyModel
      .query()
      .modify('notRevoked')
      .where({ appInstallationId, tenantId })
      .patch({ revokedAt: new Date() });
  }

  /**
   * Narrows the scopes of an installation's still-active keys to the given
   * list. Only ever narrows: a scope not already on a key is never added.
   * @param {number} appInstallationId
   * @param {number} tenantId
   * @param {string[]} ceiling - The scopes the keys may keep.
   * @param {Knex.Transaction} trx
   * @returns {Promise<number>} The count of keys changed.
   */
  async narrowScopesByInstallation(
    appInstallationId: number,
    tenantId: number,
    ceiling: string[],
    trx?: Knex.Transaction,
  ): Promise<number> {
    const keys = await this.apiKeyModel
      .query(trx)
      .modify('notRevoked')
      .where({ appInstallationId, tenantId });
    let changed = 0;
    for (const key of keys) {
      // A key with no scope list is unrestricted; an app key never is, but a
      // null list narrows to the ceiling rather than staying unrestricted.
      const current = key.scopes ?? ceiling;
      const next = current.filter((scope) => ceiling.includes(scope));
      if (key.scopes && next.length === key.scopes.length) continue;
      await this.apiKeyModel.query(trx).patchAndFetchById(key.id, {
        scopes: next,
      } as any);
      changed += 1;
    }
    return changed;
  }

  /**
   * Sets the scopes of an installation's current keys, once a widened grant
   * has been approved. The key itself is unchanged, so the app keeps using
   * the one it holds. A key on its way out after a rotation carries an
   * expiry and keeps the access it had; installation keys otherwise have none.
   * @param {number} appInstallationId
   * @param {number} tenantId
   * @param {string[]} scopes - The installation's grant, as now approved.
   * @param {Knex.Transaction} [trx]
   * @returns {Promise<number>} How many keys were changed.
   */
  async setScopesByInstallation(
    appInstallationId: number,
    tenantId: number,
    scopes: string[],
    trx?: Knex.Transaction,
  ): Promise<number> {
    return this.apiKeyModel
      .query(trx)
      .modify('notRevoked')
      .where({ appInstallationId, tenantId })
      .whereNull('expiresAt')
      .patch({ scopes } as any);
  }

  /**
   * Revokes one key of an explicit tenant, for the same out-of-request jobs
   * as `generateFor`.
   * @param {number} apiKeyId
   * @param {number} tenantId
   * @returns {Promise<number>} The count of the revoked API keys.
   */
  async revokeForTenant(apiKeyId: number, tenantId: number): Promise<number> {
    return this.apiKeyModel
      .query()
      .where({ id: apiKeyId, tenantId })
      .patch({ revokedAt: new Date() });
  }

  /**
   * Revokes an installation's keys except one, used once a freshly delivered
   * key has been accepted by the app, so the old one stops working.
   * @param {number} appInstallationId
   * @param {number} tenantId
   * @param {number} keepApiKeyId - The key to leave live.
   * @returns {Promise<number>} The count of the revoked API keys.
   */
  async revokeByInstallationExcept(
    appInstallationId: number,
    tenantId: number,
    keepApiKeyId: number,
  ): Promise<number> {
    return this.apiKeyModel
      .query()
      .modify('notRevoked')
      .where({ appInstallationId, tenantId })
      .whereNot('id', keepApiKeyId)
      .patch({ revokedAt: new Date() });
  }
}
