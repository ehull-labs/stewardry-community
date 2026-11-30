import { debounce } from 'lodash';
import React, { useEffect, useLayoutEffect, useState, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import SplitPane from 'react-split-pane';
import { withDashboard } from '@/containers/Dashboard/withDashboard';
import { withDashboardActions } from '@/containers/Dashboard/withDashboardActions';
import { useSidebarSubmnuActions, useSidebarSubmenu } from '@/hooks/state';
import { useIsCompactShell } from '@/hooks/useMediaQuery';
import { compose } from '@/utils';

import { useCompactDrawerFocus } from './useCompactDrawerFocus';

import '@/style/containers/Dashboard/CompactShell.scss';

interface DashboardSplitPaneProps {
  sidebarExpended: boolean;
  toggleSidebarExpand: (toggle?: boolean) => void;
  children?: React.ReactNode;
}

interface SplitPaneWithChildrenProps {
  allowResize?: boolean;
  split?: 'vertical' | 'horizontal';
  minSize?: number | string;
  maxSize?: number | string;
  defaultSize?: number | string;
  size?: number | string;
  onChange?: (size: number) => void;
  className?: string;
  children?: React.ReactNode;
}

const SplitPaneComponent =
  SplitPane as unknown as React.ComponentType<SplitPaneWithChildrenProps>;

function DashboardSplitPane({
  sidebarExpended,
  toggleSidebarExpand,
  children,
}: DashboardSplitPaneProps) {
  const isCompact = useIsCompactShell();
  const location = useLocation();
  const { isOpen: isSubmenuOpen } = useSidebarSubmenu();
  const { closeSidebarSubmenu } = useSidebarSubmnuActions();
  const drawerRef = useRef<HTMLDivElement>(null);
  const initialSize = 220;
  const hasResolvedCompactEntry = useRef(false);

  const isSidebarOpen =
    isCompact && sidebarExpended && hasResolvedCompactEntry.current;
  useCompactDrawerFocus(isSidebarOpen, drawerRef);

  const [defaultSize, setDefaultSize] = useState(
    parseInt(localStorage.getItem('dashboard-size') || '', 10) || initialSize,
  );
  const debounceSaveSize = useRef(
    debounce((size: number) => {
      localStorage.setItem('dashboard-size', String(size));
    }, 500),
  );
  const handleChange = (size: number) => {
    debounceSaveSize.current(size);
    setDefaultSize(size);
  };

  useEffect(() => {
    if (!isCompact) {
      hasResolvedCompactEntry.current = false;
      return;
    }

    if (!hasResolvedCompactEntry.current && sidebarExpended) {
      toggleSidebarExpand(false);
    }

    hasResolvedCompactEntry.current = true;
  }, [isCompact, sidebarExpended, toggleSidebarExpand]);

  useLayoutEffect(() => {
    if (!isCompact || !sidebarExpended) {
      return undefined;
    }

    /*
     * Escape climbs one rung at a time. Inside a section's submenu it goes
     * back to the section list; only from there does it close the drawer.
     * Dismissing both at once loses the place someone was working from.
     */
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        (event.target instanceof Element && event.target.closest('.bp4-portal'))
      ) {
        return;
      }
      if (isSubmenuOpen) {
        closeSidebarSubmenu();
      } else {
        toggleSidebarExpand(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [
    isCompact,
    sidebarExpended,
    toggleSidebarExpand,
    isSubmenuOpen,
    closeSidebarSubmenu,
  ]);

  /*
   * A closed drawer should reopen where it started. Leaving it parked on a
   * submenu means the next tap on the menu button lands somewhere the user
   * did not ask for and cannot immediately explain.
   */
  useEffect(() => {
    if (isCompact && !sidebarExpended && isSubmenuOpen) {
      closeSidebarSubmenu();
    }
  }, [isCompact, sidebarExpended, isSubmenuOpen, closeSidebarSubmenu]);

  /*
   * Navigating means the menu did its job. A drawer that stays open over the
   * page someone just chose makes every navigation a two-step.
   */
  useEffect(() => {
    if (isCompact && sidebarExpended) {
      toggleSidebarExpand(false);
    }
    // Only the destination matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  if (isCompact) {
    const [sidebar, ...content] = React.Children.toArray(children);

    return (
      <div className="dashboard-compact-shell">
        <div
          className={
            'dashboard-compact-shell__sidebar' +
            (isSidebarOpen ? ' is-open' : '')
          }
          ref={drawerRef}
          role={isSidebarOpen ? 'dialog' : undefined}
          aria-modal={isSidebarOpen ? true : undefined}
          aria-label="Navigation"
          tabIndex={-1}
          {...(!isSidebarOpen ? { inert: '' } : {})}
          aria-hidden={!isSidebarOpen}
        >
          <button
            type="button"
            className="dashboard-compact-shell__close"
            onClick={() => toggleSidebarExpand(false)}
          >
            Close menu <span aria-hidden="true">×</span>
          </button>
          {sidebar}
        </div>
        {isSidebarOpen && (
          <div
            className="dashboard-compact-shell__backdrop"
            onClick={() => toggleSidebarExpand(false)}
            aria-hidden="true"
          />
        )}
        <div
          className="dashboard-compact-shell__content"
          {...(isSidebarOpen ? { inert: '', 'aria-hidden': true } : {})}
        >
          {content}
        </div>
      </div>
    );
  }

  return (
    <SplitPaneComponent
      allowResize={sidebarExpended}
      split="vertical"
      minSize={180}
      maxSize={300}
      defaultSize={sidebarExpended ? defaultSize : 50}
      size={sidebarExpended ? defaultSize : 50}
      onChange={handleChange}
      className="primary"
    >
      {children}
    </SplitPaneComponent>
  );
}

export default compose(
  withDashboard(({ sidebarExpended }) => ({ sidebarExpended })),
  withDashboardActions,
)(DashboardSplitPane);
