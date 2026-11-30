import { SystemModel } from '@/modules/System/models/SystemModel';
import { Model, Pojo } from 'objection';

export class ApiKeyModel extends SystemModel {
  /**
   * Legacy plaintext key, only populated for keys issued before hashing was
   * introduced. Newly generated keys leave it null.
   */
  readonly key?: string;
  readonly keyHash?: string;
  readonly keyPrefix?: string;
  readonly name?: string;
  readonly scopes?: string[];
  readonly appInstallationId?: number;
  /**
   * The first-party client that minted the key, e.g. `desktop`. Null for keys
   * people create themselves. A client key stops working when the
   * organisation's plan no longer includes that client.
   */
  readonly client?: string | null;
  readonly lastUsedAt?: Date;
  readonly createdAt: Date;
  readonly expiresAt?: Date;
  readonly revokedAt?: Date;
  readonly userId: number;
  readonly tenantId: number;

  get revoked() {
    return !!this.revokedAt;
  }

  /**
   * Whether the key has passed its expiry. Derived rather than stored, so it
   * cannot drift from the check `AuthApiKeyAuthorizeService` actually applies.
   */
  get expired() {
    return !!this.expiresAt && new Date(this.expiresAt) < new Date();
  }

  static get virtualAttributes() {
    return ['revoked', 'expired'];
  }

  /**
   * Table name
   */
  static get tableName() {
    return 'api_keys';
  }

  /**
   * Timestamps columns.
   */
  get timestamps() {
    return ['createdAt'];
  }

  /**
   * Json columns.
   */
  static get jsonAttributes() {
    return ['scopes'];
  }

  /**
   * Keeps the key material out of every serialized payload, whatever selects it.
   * @param {Pojo} json - The serialized model attributes.
   * @returns {Pojo} The serialized attributes without any key material.
   */
  $formatJson(json: Pojo): Pojo {
    const formattedJson = super.$formatJson(json);

    delete formattedJson.key;
    delete formattedJson.keyHash;

    return formattedJson;
  }

  /**
   * Relation mappings for Objection.js
   */
  static get relationMappings() {
    const { SystemUser } = require('../../System/models/SystemUser');
    const { TenantModel } = require('../../System/models/TenantModel');

    return {
      user: {
        relation: Model.BelongsToOneRelation,
        modelClass: SystemUser,
        join: {
          from: 'api_keys.userId',
          to: 'users.id',
        },
      },
      tenant: {
        relation: Model.BelongsToOneRelation,
        modelClass: TenantModel,
        join: {
          from: 'api_keys.tenantId',
          to: 'tenants.id',
        },
      },
    };
  }

  /**
   * Model modifiers.
   */
  static get modifiers() {
    return {
      notRevoked(query) {
        query.whereNull('revokedAt');
      },

      /**
       * Selects the publicly exposable columns, the key material excluded.
       */
      publicColumns(query) {
        query.select([
          'id',
          'name',
          'keyPrefix',
          'scopes',
          'appInstallationId',
          'client',
          'userId',
          'tenantId',
          'createdAt',
          'expiresAt',
          'revokedAt',
          'lastUsedAt',
        ]);
      },
    };
  }
}
