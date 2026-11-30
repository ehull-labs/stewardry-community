import { Transformer } from '@/modules/Transformer/Transformer';
import { API_SCOPE_LABELS, ApiScope } from '@/common/types/Scopes';
import { getImpliedScopes, getScopeTier } from '@/common/types/ScopeTiers';
import { IScopeDescriptor } from '../Marketplace.types';
import { MarketplaceApp } from '../models/MarketplaceApp.model';

export class MarketplaceAppTransformer extends Transformer {
  /**
   * Include these attributes to the marketplace app object.
   * @returns {string[]}
   */
  public includeAttributes = (): string[] => {
    return [
      'scopes',
      'publishedAtFormatted',
      'requiresEntitlement',
      'launchIncludesUser',
      'launchIncludesManage',
      'onSale',
    ];
  };

  /**
   * Exclude these attributes from the marketplace app object.
   * @returns {string[]}
   */
  public excludeAttributes = (): string[] => {
    return ['createdByUserId'];
  };

  /**
   * The flag as a boolean: the database hands back 0 or 1.
   * @param {MarketplaceApp} app
   * @returns {boolean}
   */
  public requiresEntitlement = (app: MarketplaceApp): boolean => {
    return Boolean(app.requiresEntitlement);
  };

  /**
   * Whether a launch names the user, as a boolean.
   * @param {MarketplaceApp} app
   * @returns {boolean}
   */
  public launchIncludesUser = (app: MarketplaceApp): boolean => {
    return Boolean(app.launchIncludesUser);
  };

  /**
   * Whether a launch says if the person may manage apps, as a boolean.
   * @param {MarketplaceApp} app
   * @returns {boolean}
   */
  public launchIncludesManage = (app: MarketplaceApp): boolean => {
    return Boolean(app.launchIncludesManage);
  };

  /**
   * Whether the app can be newly installed, as a boolean.
   * @param {MarketplaceApp} app
   * @returns {boolean}
   */
  public onSale = (app: MarketplaceApp): boolean => {
    return app.onSale === undefined || app.onSale === null
      ? true
      : Boolean(app.onSale);
  };

  /**
   * Decorates every requested scope with its consent-screen label, its risk
   * tier and what it implies, so the consent screen and the review ledger can
   * render the permission list without a second lookup — and so the tiering
   * stays server-owned rather than duplicated in a client constant that rots
   * the day a 34th scope is added.
   * @param {MarketplaceApp} app
   * @returns {IScopeDescriptor[]}
   */
  public scopes = (app: MarketplaceApp): IScopeDescriptor[] => {
    const scopesRequested = app.scopesRequested || [];

    return scopesRequested.map((scope: string) => ({
      scope,
      label: API_SCOPE_LABELS[scope as ApiScope] || scope,
      tier: getScopeTier(scope),
      implies: getImpliedScopes(scope),
    }));
  };

  /**
   * Retrieves the formatted published at date.
   * @param {MarketplaceApp} app
   * @returns {string}
   */
  public publishedAtFormatted = (app: MarketplaceApp): string => {
    return this.formatDate(app.publishedAt);
  };
}
