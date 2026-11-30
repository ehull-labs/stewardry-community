import { Model, Pojo } from 'objection';
import { SystemModel } from '@/modules/System/models/SystemModel';
import type { WebhookDelivery } from './WebhookDelivery.model';

export class WebhookSubscription extends SystemModel {
  public readonly id: number;
  public readonly tenantId: number;
  public readonly appInstallationId: number | null;
  public readonly eventName: string;
  public readonly targetUrl: string;
  public readonly signingSecret: string;
  public readonly active: boolean;
  public readonly consecutiveFailures: number;
  public readonly disabledAt: Date | null;
  public readonly createdAt: Date;
  public readonly updatedAt: Date;

  public readonly deliveries?: WebhookDelivery[];

  /**
   * Table name.
   */
  static get tableName() {
    return 'webhook_subscriptions';
  }

  /**
   * Timestamps columns.
   */
  get timestamps() {
    return ['createdAt', 'updatedAt'];
  }

  /**
   * Whether the subscription is currently switched off.
   * @returns {boolean}
   */
  get disabled() {
    return !this.active;
  }

  /**
   * Virtual attributes.
   * @returns {string[]}
   */
  static get virtualAttributes() {
    return ['disabled'];
  }

  /**
   * Keeps the signing secret out of every serialized representation.
   * The plaintext secret is only ever returned by the create endpoint, straight
   * from the command that minted it.
   * @param {Pojo} json - The externally serializable representation.
   * @returns {Pojo}
   */
  $formatJson(json: Pojo): Pojo {
    const formatted = super.$formatJson(json);

    delete formatted.signingSecret;
    delete formatted.signing_secret;

    return formatted;
  }

  /**
   * Model modifiers.
   */
  static get modifiers() {
    return {
      active(query) {
        query.where('active', true);
      },
      forTenant(query, tenantId: number) {
        query.where('tenantId', tenantId);
      },
      forEvent(query, eventName: string) {
        query.where('eventName', eventName);
      },
    };
  }

  /**
   * Relation mappings for Objection.js
   */
  static get relationMappings() {
    const { WebhookDelivery } = require('./WebhookDelivery.model');
    const { TenantModel } = require('../../System/models/TenantModel');

    return {
      deliveries: {
        relation: Model.HasManyRelation,
        modelClass: WebhookDelivery,
        join: {
          from: 'webhook_subscriptions.id',
          to: 'webhook_deliveries.subscriptionId',
        },
      },
      tenant: {
        relation: Model.BelongsToOneRelation,
        modelClass: TenantModel,
        join: {
          from: 'webhook_subscriptions.tenantId',
          to: 'tenants.id',
        },
      },
    };
  }
}
