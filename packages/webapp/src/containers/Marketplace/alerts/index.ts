import { lazy } from 'react';

const UninstallAppAlert = lazy(() =>
  import('./UninstallAppAlert').then((m) => ({
    default: m.UninstallAppAlert,
  })),
);

/**
 * Marketplace alerts.
 */
export const MarketplaceAlerts = [
  { name: 'marketplace-app-uninstall', component: UninstallAppAlert },
];
