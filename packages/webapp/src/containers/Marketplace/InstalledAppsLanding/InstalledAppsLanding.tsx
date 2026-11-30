import React from 'react';
import intl from 'react-intl-universal';
import styled from 'styled-components';
import {
  MarketplacePageHeading,
  MarketplacePageSubheading,
} from '../_components';
import { AppsDirectory } from './AppsDirectory';
import { InstalledAppsLandingActionsBar } from './InstalledAppsLandingActionsBar';
import { DashboardPageContent } from '@/components';

/**
 * The Apps page: the apps the organization has, and the ones it can add,
 * with each app's details and its next step (open, install or remove).
 * @returns {JSX.Element}
 */
export function InstalledAppsLanding() {
  return (
    <>
      <InstalledAppsLandingActionsBar />

      <DashboardPageContent>
        <InstalledAppsLandingHeader>
          <MarketplacePageHeading>
            {intl.get('marketplace.directory.heading')}
          </MarketplacePageHeading>
          <MarketplacePageSubheading>
            {intl.get('marketplace.directory.subheading')}
          </MarketplacePageSubheading>
        </InstalledAppsLandingHeader>

        <AppsDirectory />
      </DashboardPageContent>
    </>
  );
}

const InstalledAppsLandingHeader = styled.div`
  padding: 24px 24px 16px;

  @media (max-width: 1023px) {
    padding: 20px 16px 12px;
  }

  @media (max-width: 639px) {
    padding: 16px 8px 8px;
  }
`;
