import React from 'react';
import { Switch, Route } from 'react-router-dom';
import '@/style/pages/Dashboard/Dashboard.scss';
import DashboardProvider from './DashboardProvider';
import { DashboardSockets } from './DashboardSockets';
import GlobalHotkeys from './GlobalHotkeys';
import { LegacyQuoteRedirect } from './LegacyQuoteRedirect';
import DashboardContent from '@/components/Dashboard/DashboardContent';
import DashboardSplitPane from '@/components/Dashboard/DashboardSplitePane';
import DialogsContainer from '@/components/DialogsContainer';
import DrawersContainer from '@/components/DrawersContainer';
import PreferencesPage from '@/components/Preferences/PreferencesPage';
import { AlertsContainer } from '@/containers/AlertsContainer';
import { Sidebar } from '@/containers/Dashboard/Sidebar/Sidebar';
import { DashboardUniversalSearch } from '@/containers/UniversalSearch/DashboardUniversalSearch';
import { LEGACY_QUOTE_ROUTE_PATHS } from '@/routes/legacyQuoteRoutes';

/**
 * Dashboard preferences.
 */
function DashboardPreferences() {
  return (
    <div className="dashboard-layout">
      <div className="dashboard-layout__main">
        <DashboardSplitPane>
          <Sidebar />
          <PreferencesPage />
        </DashboardSplitPane>
      </div>
    </div>
  );
}

/**
 * Dashboard other routes.
 */
function DashboardAnyPage() {
  return (
    <div className="dashboard-layout">
      <div className="dashboard-layout__main">
        <DashboardSplitPane>
          <Sidebar />
          <DashboardContent />
        </DashboardSplitPane>
      </div>
    </div>
  );
}

/**
 * Dashboard page.
 */
export default function Dashboard() {
  return (
    <DashboardProvider>
      <Switch>
        <Route
          path={LEGACY_QUOTE_ROUTE_PATHS}
          component={LegacyQuoteRedirect}
        />
        <Route path="/preferences" component={DashboardPreferences} />
        <Route path="/" component={DashboardAnyPage} />
      </Switch>

      <DashboardSockets />
      <DashboardUniversalSearch />
      <GlobalHotkeys />
      <DialogsContainer />
      <DrawersContainer />
      <AlertsContainer />
    </DashboardProvider>
  );
}
