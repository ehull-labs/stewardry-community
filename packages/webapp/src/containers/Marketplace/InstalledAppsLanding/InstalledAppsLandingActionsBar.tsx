import { Button, Classes, NavbarGroup } from '@blueprintjs/core';
import React from 'react';
import intl from 'react-intl-universal';
import { useMarketplaceStore } from '../useMarketplaceStore';
import { DashboardActionsBar } from '@/components';

/**
 * Installed apps actions bar: browsing apps opens the outside marketplace,
 * when this deployment has one.
 * @returns {JSX.Element}
 */
export function InstalledAppsLandingActionsBar() {
  const { storeUrl, openStore } = useMarketplaceStore();

  return (
    <DashboardActionsBar>
      <NavbarGroup>
        {storeUrl && (
          <Button
            className={Classes.MINIMAL}
            icon={'shop'}
            rightIcon={'share'}
            text={intl.get('marketplace.browse_apps')}
            onClick={openStore}
            data-testId={'installed-apps-browse-store'}
          />
        )}
      </NavbarGroup>
    </DashboardActionsBar>
  );
}
