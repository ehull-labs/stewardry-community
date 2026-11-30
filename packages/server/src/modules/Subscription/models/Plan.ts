import { SystemModel } from '@/modules/System/models/SystemModel';
import { Model, mixin } from 'objection';

export class Plan extends mixin(SystemModel) {
  public readonly slug: string;
  public readonly price: number;
  public readonly invoiceInternal: 'month' | 'year';
  public readonly invoicePeriod: number;
  public readonly trialPeriod: string;
  public readonly trialInterval: number;
  /** What the plan unlocks beyond the basics, e.g. `desktop`. */
  public readonly features?: string[] | null;

  /**
   * Table name.
   */
  static get tableName() {
    return 'subscription_plans';
  }

  /**
   * Timestamps columns.
   */
  get timestamps() {
    return ['createdAt', 'updatedAt'];
  }

  /**
   * Defined virtual attributes.
   */
  static get virtualAttributes() {
    return ['isFree', 'hasTrial'];
  }

  static get jsonAttributes() {
    return ['features'];
  }

  /**
   * Model modifiers.
   */
  static get modifiers() {
    return {
      getFeatureBySlug(builder, featureSlug) {
        builder.where('slug', featureSlug);
      },
    };
  }

  /**
   * Relationship mapping.
   */
  static get relationMappings() {
    const { PlanSubscription } = require('./PlanSubscription');

    return {
      /**
       * The plan may have many subscriptions.
       */
      subscriptions: {
        relation: Model.HasManyRelation,
        modelClass: PlanSubscription,
        join: {
          from: 'subscription_plans.id',
          to: 'subscription_plan_subscriptions.planId',
        },
      },
    };
  }

  /**
   * Check if plan is free.
   * @return {boolean}
   */
  /**
   * Whether the plan includes the given feature.
   * @param {string} feature - A `PlanFeature`.
   * @returns {boolean}
   */
  hasFeature(feature: string): boolean {
    return Array.isArray(this.features) && this.features.includes(feature);
  }

  isFree() {
    return this.price <= 0;
  }

  /**
   * Check if plan is paid.
   * @return {boolean}
   */
  isPaid() {
    return !this.isFree();
  }

  /**
   * Check if plan has trial.
   * @return {boolean}
   */
  hasTrial() {
    return this.trialPeriod && this.trialInterval;
  }
}
