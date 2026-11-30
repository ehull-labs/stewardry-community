import { Model } from 'objection';
import { SystemModel } from '@/modules/System/models/SystemModel';
import { AppSource, AppStatus } from '../Marketplace.types';

export class MarketplaceApp extends SystemModel {
  public readonly slug: string;
  public readonly name: string;
  public readonly publisherName: string;
  public readonly publisherEmail?: string;
  public readonly shortDescription?: string;
  public readonly description?: string;
  public readonly iconUrl?: string;
  public readonly websiteUrl?: string;
  /**
   * Where the app's own interface lives, if it publishes one. Apps are
   * separate products on their own origins; the platform links out to them.
   */
  public readonly launchUrl?: string;
  public readonly supportUrl?: string;
  public readonly scopesRequested: string[];
  public readonly webhookUrl?: string;
  public readonly webhookEvents?: string[];
  public readonly redirectUri?: string;
  public readonly installUrl?: string;
  /**
   * Whether an organisation needs a billing-service yes to use this app. Only
   * matters when the billing service has no answer for the organisation from
   * the last day: flagged apps are then refused, others allowed. On by default.
   */
  public readonly requiresEntitlement: boolean;
  /**
   * Whether a launch names the user and signs over their id. Off by default,
   * because an app verifying the older statement would refuse the newer one.
   */
  public readonly launchIncludesUser: boolean;
  /**
   * Whether a launch says if the person may manage this organisation's apps
   * (`manage`, "1" or "0") and signs over it. Off by default, for the same
   * reason as `launchIncludesUser`.
   */
  public readonly launchIncludesManage: boolean;
  public readonly status: AppStatus;
  /** `app_list` once the signed app list manages the row; read-only here. */
  public readonly source: AppSource;
  /** Off sale: new installations are refused, existing ones keep working. */
  public readonly onSale: boolean;
  /** A one-line price from the app list, shown at consent. */
  public readonly priceSummary?: string;
  public readonly createdByUserId?: number;
  public readonly submittedAt?: Date;
  public readonly reviewedAt?: Date;
  public readonly publishedAt?: Date;
  public readonly createdAt: Date;
  public readonly updatedAt: Date;

  /**
   * The publisher account that filed a listing made here before listings
   * moved to the catalogue provider. Never serialized wholesale.
   */
  public readonly createdByUser?: Record<string, any>;

  /**
   * Table name.
   */
  static get tableName() {
    return 'marketplace_apps';
  }

  /**
   * Timestamps columns.
   */
  get timestamps() {
    return ['createdAt', 'updatedAt'];
  }

  /**
   * Json columns.
   */
  static get jsonAttributes() {
    return ['scopesRequested', 'webhookEvents'];
  }

  /**
   * Virtual attributes.
   * @returns {string[]}
   */
  static get virtualAttributes() {
    return ['isPublished', 'isFromAppList'];
  }

  /**
   * Whether the signed app list manages this listing.
   * @returns {boolean}
   */
  get isFromAppList() {
    return this.source === AppSource.AppList;
  }

  /**
   * Determines whether the app is publicly listed and installable.
   * @returns {boolean}
   */
  get isPublished() {
    return this.status === AppStatus.Published;
  }

  /**
   * Model modifiers.
   */
  static get modifiers() {
    return {
      /**
       * Filters the published apps only.
       */
      published(query) {
        query.where('status', AppStatus.Published);
      },
    };
  }

  /**
   * Relation mappings for Objection.js
   */
  static get relationMappings() {
    const { AppInstallation } = require('./AppInstallation.model');
    const { SystemUser } = require('../../System/models/SystemUser');

    return {
      installations: {
        relation: Model.HasManyRelation,
        modelClass: AppInstallation,
        join: {
          from: 'marketplace_apps.id',
          to: 'app_installations.appId',
        },
      },
      createdByUser: {
        relation: Model.BelongsToOneRelation,
        modelClass: SystemUser,
        join: {
          from: 'marketplace_apps.createdByUserId',
          to: 'users.id',
        },
      },
    };
  }
}
