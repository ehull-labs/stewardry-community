import { useCallback } from 'react';
import { useCurrentOrganization } from '@/hooks/query/organization/queries';

/**
 * The outside marketplace apps are browsed on (MARKETPLACE_STORE_URL), if
 * this deployment has one. Its Install buttons come back to
 * `/marketplace/install/:slug` here.
 */
export function useMarketplaceStore() {
  const { data: organization } = useCurrentOrganization();
  const storeUrl: string | null =
    (organization as { marketplaceStoreUrl?: string | null } | undefined)
      ?.marketplaceStoreUrl || null;

  const openStore = useCallback(() => {
    if (storeUrl) window.open(storeUrl, '_blank', 'noopener,noreferrer');
  }, [storeUrl]);

  return { storeUrl, openStore };
}
