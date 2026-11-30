import { Model } from 'objection';
import { SystemModel } from '@/modules/System/models/SystemModel';
import { InstallationStatus } from '../Marketplace.types';
import { MarketplaceApp } from './MarketplaceApp.model';

export class AppInstallation extends SystemModel {
  public readonly appId: number;
  public readonly tenantId: number;
  public readonly installedByUserId?: number;
  public readonly scopesGranted: string[];
  /**
   * What the listing asked for when this access was last consented to,
   * granted or declined. Null only on a row from before it was recorded.
   */
  public readonly scopesOffered?: string[] | null;
  public readonly status: InstallationStatus;

  /**
   * What this installation's app last told the platform about its own build.
   *
   * Reported by the app through this installation's credential, never typed by
   * an admin: a version a person maintains by hand goes stale the first time
   * nobody remembers.
   *
   * Held here rather than on the app so that one workspace's report cannot
   * change what another workspace reads. Null until an app reports, which most
   * never will — reporting is offered, not required.
   */
  public readonly reportedVersion?: string;
  public readonly reportedCommit?: string;
  public readonly reportedBuiltAt?: Date;
  public readonly reportedEnvironment?: string;
  public readonly buildReportedAt?: Date;

  public readonly installedAt: Date;
  public readonly uninstalledAt?: Date;
  public readonly createdAt: Date;
  public readonly updatedAt: Date;

  public readonly app?: MarketplaceApp;

  /**
   * Table name.
   */
  static get tableName() {
    return 'app_installations';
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
    return ['scopesGranted', 'scopesOffered'];
  }

  /**
   * Virtual attributes.
   * @returns {string[]}
   */
  static get virtualAttributes() {
    return ['isActive'];
  }

  /**
   * Determines whether the installation is still live.
   * @returns {boolean}
   */
  get isActive() {
    return this.status === InstallationStatus.Active;
  }

  /**
   * Model modifiers.
   */
  static get modifiers() {
    return {
      /**
       * Filters the active installations only.
       */
      active(query) {
        query.where('status', InstallationStatus.Active);
      },
    };
  }

  /**
   * Relation mappings for Objection.js
   */
  static get relationMappings() {
    // Required here rather than imported: the models reference each other, and
    // a top-level import would be undefined at load time.
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { TenantModel } = require('../../System/models/TenantModel');
    const { SystemUser } = require('../../System/models/SystemUser');
    /* eslint-enable @typescript-eslint/no-require-imports */

    return {
      app: {
        relation: Model.BelongsToOneRelation,
        modelClass: MarketplaceApp,
        join: {
          from: 'app_installations.appId',
          to: 'marketplace_apps.id',
        },
      },
      tenant: {
        relation: Model.BelongsToOneRelation,
        modelClass: TenantModel,
        join: {
          from: 'app_installations.tenantId',
          to: 'tenants.id',
        },
      },
      installedByUser: {
        relation: Model.BelongsToOneRelation,
        modelClass: SystemUser,
        join: {
          from: 'app_installations.installedByUserId',
          to: 'users.id',
        },
      },
    };
  }
}
