// @ts-nocheck
import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import PreferencesSidebarContainer from './PreferencesSidebarContainer';
import { visiblePreferences } from './visiblePreferences';
import { FormattedMessage as T } from '@/components';
import { PreferencesMenu } from '@/constants/preferencesMenu';
import { useCurrentOrganization } from '@/hooks/query/organization';
import '@/style/pages/Preferences/Sidebar.scss';

export default function PreferencesSidebar() {
  const { pathname } = useLocation();
  const { data: organization } = useCurrentOrganization();
  const billingAvailable = Boolean(organization?.billingLaunchAvailable);
  const items = visiblePreferences(PreferencesMenu, billingAvailable);
  return (
    <PreferencesSidebarContainer>
      <div className="preferences-sidebar__head">
        <h2>
          <T id="preferences" />
        </h2>
        <Link className="preferences-sidebar__back" to="/">
          Back to app
        </Link>
      </div>
      <nav aria-label="Settings sections">
        <ul className="bp4-menu preferences-sidebar__menu">
          {items.map((item, index) =>
            item.divider ? (
              <li key={index} className="bp4-menu-header">
                {item.title}
              </li>
            ) : (
              <li key={item.href || index}>
                {item.disabled ? (
                  <span className="bp4-menu-item bp4-disabled">
                    {item.text}
                  </span>
                ) : (
                  <Link
                    to={item.href}
                    aria-current={pathname === item.href ? 'page' : undefined}
                    className={`bp4-menu-item${pathname === item.href ? ' bp4-active' : ''}`}
                  >
                    {item.text}
                  </Link>
                )}
              </li>
            ),
          )}
        </ul>
      </nav>
    </PreferencesSidebarContainer>
  );
}
