import { Transformer } from '@/modules/Transformer/Transformer';
import { API_SCOPE_LABELS, ApiScope } from '@/common/types/Scopes';
import { getImpliedScopes, getScopeTier } from '@/common/types/ScopeTiers';
import { IAppBuild, IScopeDescriptor } from '../Marketplace.types';
import { AppInstallation } from '../models/AppInstallation.model';
import { MarketplaceAppTransformer } from './MarketplaceApp.transformer';
import { pendingScopes } from './pendingScopes';

/**
 * Normalises a stored timestamp to ISO 8601.
 *
 * A `Date` is what the driver hands back for a datetime column, and is passed
 * straight through. A string is accepted too, but only in the shape MySQL
 * writes — `YYYY-MM-DD HH:MM:SS`, which carries no zone — and it is read as
 * UTC explicitly rather than handed to `new Date`, which would read it in the
 * server's local zone and move the timestamp by the offset without failing.
 * Anything else is refused rather than guessed at.
 * @param {Date | string | undefined} value - The stored timestamp.
 * @returns {string | null} ISO 8601, or null.
 */
const toIso = (value?: Date | string): string | null => {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  const mysqlDateTime = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/.exec(
    value,
  );
  if (!mysqlDateTime) return null;

  const asUtc = new Date(`${mysqlDateTime[1]}T${mysqlDateTime[2]}Z`);
  return Number.isNaN(asUtc.getTime()) ? null : asUtc.toISOString();
};

export class AppInstallationTransformer extends Transformer {
  /**
   * Include these attributes to the app installation object.
   * @returns {string[]}
   */
  public includeAttributes = (): string[] => {
    return [
      'scopes',
      'pendingScopes',
      'app',
      'build',
      'installedAtFormatted',
      'uninstalledAtFormatted',
    ];
  };

  /**
   * Exclude these attributes from the app installation object.
   * @returns {string[]}
   */
  public excludeAttributes = (): string[] => {
    return [
      'tenantId',
      'scopesOffered',
      // Folded into `build` below rather than served loose, so a client reads
      // one object that is either there or not.
      'reportedVersion',
      'reportedCommit',
      'reportedBuiltAt',
      'reportedEnvironment',
      'buildReportedAt',
    ];
  };

  /**
   * What this installation's app last reported about its build, or null if it
   * never has.
   *
   * Null rather than an object of empty strings: "this app has never reported"
   * and "this app reported an empty version" are different facts, and a screen
   * should be able to tell them apart without inspecting every field.
   *
   * `reportedAt` is carried alongside `builtAt` because they answer different
   * questions. A build compiled in March and last heard from in March is
   * abandoned; one compiled in March and reporting this morning is merely
   * stable. Without both, the two look identical.
   * @param {AppInstallation} installation
   * @returns {IAppBuild | null}
   */
  public build = (installation: AppInstallation): IAppBuild | null => {
    if (!installation.reportedVersion) return null;

    return {
      version: installation.reportedVersion,
      commit: installation.reportedCommit ?? null,
      builtAt: toIso(installation.reportedBuiltAt),
      environment: installation.reportedEnvironment ?? null,
      reportedAt: toIso(installation.buildReportedAt),
    };
  };

  /**
   * Decorates every granted scope with its consent-screen label, so the
   * installed apps screen can render the permission list without a second
   * lookup.
   * @param {AppInstallation} installation
   * @returns {IScopeDescriptor[]}
   */
  public scopes = (installation: AppInstallation): IScopeDescriptor[] => {
    const scopesGranted = installation.scopesGranted || [];

    return scopesGranted.map((scope: string) => ({
      scope,
      label: API_SCOPE_LABELS[scope as ApiScope] || scope,
      tier: getScopeTier(scope),
      implies: getImpliedScopes(scope),
    }));
  };

  /**
   * What the app's listing now asks for beyond what this organisation was
   * offered, labelled like `scopes`. Empty unless the listing widened since
   * the install; the app runs on its old access until someone approves.
   * @param {AppInstallation} installation
   * @returns {IScopeDescriptor[]}
   */
  public pendingScopes = (installation: AppInstallation): IScopeDescriptor[] =>
    pendingScopes(
      installation.app?.scopesRequested || [],
      installation.scopesGranted || [],
      installation.scopesOffered,
    ).map((scope: string) => ({
      scope,
      label: API_SCOPE_LABELS[scope as ApiScope] || scope,
      tier: getScopeTier(scope),
      implies: getImpliedScopes(scope),
    }));

  /**
   * Transformes the associated marketplace app.
   * @param {AppInstallation} installation
   * @returns {Record<string, any>}
   */
  public app = (installation: AppInstallation) => {
    return this.item(installation.app, new MarketplaceAppTransformer());
  };

  /**
   * Retrieves the formatted installed at date.
   * @param {AppInstallation} installation
   * @returns {string}
   */
  public installedAtFormatted = (installation: AppInstallation): string => {
    return this.formatDate(installation.installedAt);
  };

  /**
   * Retrieves the formatted uninstalled at date.
   * @param {AppInstallation} installation
   * @returns {string}
   */
  public uninstalledAtFormatted = (installation: AppInstallation): string => {
    return this.formatDate(installation.uninstalledAt);
  };
}
