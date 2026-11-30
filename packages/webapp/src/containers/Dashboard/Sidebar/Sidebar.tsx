// @ts-nocheck
import React from 'react';
import { SidebarOverlayBinded } from '../SidebarOverlay';
import { SidebarSubmenuPanel } from '../SidebarSubmenuPanel';
import { useMainSidebarMenu } from './hooks';
import { SidebarContainer } from './SidebarContainer';
import { SidebarHead } from './SidebarHead';
import { SidebarMenu } from './SidebarMenu';
import { useIsCompactShell } from '@/hooks/useMediaQuery';

import '@/style/containers/Dashboard/Sidebar.scss';

/**
 * Dashboard sidebar.
 * @returns {JSX.Element}
 */
export function Sidebar() {
  const menu = useMainSidebarMenu();
  const isCompact = useIsCompactShell();

  /*
   * Two ways to show a section's children, chosen by how much room there is.
   *
   * Wide: a flyout beside the sidebar, both levels visible at once.
   * Narrow: the children take over the drawer, one level at a time. The flyout
   * is not merely cramped down here — it portals into the split pane, which the
   * compact shell does not build, so it lands underneath the drawer and cannot
   * be seen at all.
   */
  return (
    <>
      <SidebarContainer>
        <SidebarHead />

        <div className="sidebar__menu">
          <SidebarMenu menu={menu} />
        </div>
        {!isCompact && <SidebarOverlayBinded />}
        <SidebarFooterVersion />
      </SidebarContainer>

      {isCompact && <SidebarSubmenuPanel />}
    </>
  );
}

/**
 * Sidebar footer version.
 * @returns {React.JSX}
 */
function SidebarFooterVersion() {
  const { REACT_APP_VERSION } = process.env;

  if (!REACT_APP_VERSION) {
    return null;
  }
  return <div className="sidebar__version">v{REACT_APP_VERSION}</div>;
}
