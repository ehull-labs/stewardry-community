import { Model } from 'objection';
import { SystemModel } from '@/modules/System/models/SystemModel';
import type { WebhookSubscription } from './WebhookSubscription.model';

export class WebhookDelivery extends SystemModel {
  public readonly id: number;
  public readonly subscriptionId: number;
  public readonly tenantId: number;
  public readonly eventName: string;
  public readonly payload: Record<string, any>;
  public readonly responseStatus: number | null;
  public readonly responseBody: string | null;
  public readonly attempts: number;
  public readonly deliveredAt: Date | null;
  public readonly failedAt: Date | null;
  public readonly nextRetryAt: Date | null;
  public readonly createdAt: Date;
  public readonly updatedAt: Date;

  public readonly subscription?: WebhookSubscription;

  /**
   * Table name.
   */
  static get tableName() {
    return 'webhook_deliveries';
  }

  /**
   * Columns holding json documents.
   */
  static get jsonAttributes() {
    return ['payload'];
  }

  /**
   * Timestamps columns.
   */
  get timestamps() {
    return ['createdAt', 'updatedAt'];
  }

  /**
   * Whether the delivery reached the endpoint.
   * @returns {boolean}
   */
  get delivered() {
    return !!this.deliveredAt;
  }

  /**
   * Whether the delivery is done retrying and never landed.
   * @returns {boolean}
   */
  get failed() {
    return !this.deliveredAt && !!this.failedAt;
  }

  /**
   * Virtual attributes.
   * @returns {string[]}
   */
  static get virtualAttributes() {
    return ['delivered', 'failed'];
  }

  /**
   * Model modifiers.
   */
  static get modifiers() {
    return {
      forTenant(query, tenantId: number) {
        query.where('tenantId', tenantId);
      },
      forSubscription(query, subscriptionId: number) {
        query.where('subscriptionId', subscriptionId);
      },
    };
  }

  /**
   * Relation mappings for Objection.js
   */
  static get relationMappings() {
    const { WebhookSubscription } = require('./WebhookSubscription.model');

    return {
      subscription: {
        relation: Model.BelongsToOneRelation,
        modelClass: WebhookSubscription,
        join: {
          from: 'webhook_deliveries.subscriptionId',
          to: 'webhook_subscriptions.id',
        },
      },
    };
  }
}
