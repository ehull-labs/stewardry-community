// @ts-nocheck
import { deepdash } from '@/utils/deep';

const deepDashConfig = {
  childrenPath: 'children',
  pathFormat: 'array',
};

/**
 * Hides the "Browse apps" item when no outside marketplace is configured, and
 * points it at the one that is.
 *
 * The menu can be null: deepdash's filterDeep answers null, not an empty list,
 * when an earlier filter leaves nothing (a closed submenu, or a section the
 * person may not see). That null is passed on untouched, as the steps after
 * this one expect it.
 * @param {ISidebarMenuItem[] | null} menu
 * @param {string | null} storeUrl
 * @returns {ISidebarMenuItem[] | null}
 */
export function resolveMarketplaceStore(menu, storeUrl) {
  if (!menu) return menu;

  const kept = deepdash.filterDeep(
    menu,
    (item) => !!item && (!item.marketplaceStore || !!storeUrl),
    deepDashConfig,
  );
  if (!kept) return kept;

  return deepdash.mapValuesDeep(
    kept,
    (item) =>
      item && item.marketplaceStore ? { ...item, href: storeUrl } : item,
    deepDashConfig,
  );
}
