// @ts-nocheck
import { Icon } from '@blueprintjs/core';
import classNames from 'classnames';
import React from 'react';
import { Link } from 'react-router-dom';
import { useSubSidebarMenu, useSubSidebarMenuTitle } from '../Sidebar/hooks';
import { ISidebarMenuItemType } from '../Sidebar/interfaces';
import { useSidebarSubmnuActions, useSidebarSubmenu } from '@/hooks/state';

import '@/style/containers/Dashboard/SidebarSubmenuPanel.scss';

/**
 * The drawer's second level, on compact screens.
 *
 * The desktop sidebar shows a section's children in a flyout beside it, which
 * needs roughly 490px of horizontal room for the two panels. A phone does not
 * have it, so here the same children take over the drawer instead: one panel
 * at a time, reached by tapping the section and left by the back row. The list
 * of sections is still there underneath, unscrolled, waiting.
 *
 * This renders as a sibling of `.sidebar` inside the drawer, not inside it, so
 * it can cover the section list without inheriting its scroll position.
 */
export function SidebarSubmenuPanel() {
  const { isOpen, submenuId } = useSidebarSubmenu();
  const { closeSidebarSubmenu } = useSidebarSubmnuActions();

  /*
   * Closing clears the id immediately, so render the last section instead:
   * otherwise the panel empties itself and then spends 200ms sliding a blank
   * rectangle off the screen.
   */
  const [shownId, setShownId] = React.useState(submenuId);

  React.useEffect(() => {
    if (submenuId) {
      setShownId(submenuId);
    }
  }, [submenuId]);

  const items = useSubSidebarMenu(shownId);
  const title = useSubSidebarMenuTitle(shownId);
  const panelRef = React.useRef(null);
  const opener = React.useRef(null);

  /*
   * Move focus into the panel when it arrives, so a screen reader announces
   * where it went and the next Tab lands on the back control rather than back
   * in the section list, which is now hidden behind it.
   *
   * The region takes focus rather than the back button: focusing a button
   * draws a focus ring even when the panel was opened by tapping, which is a
   * keyboard signal shown to someone who never touched a keyboard.
   */
  React.useLayoutEffect(() => {
    if (isOpen && panelRef.current) {
      // Making the parent inert can blur its active button during the commit.
      // Find the actual trigger instead of capturing the already-blurred body.
      opener.current = document.querySelector(
        `[data-sidebar-submenu="${CSS.escape(submenuId)}"]`,
      );
      panelRef.current.focus({ preventScroll: true });
    } else if (opener.current?.isConnected) {
      // The parent menu is no longer inert after this render.
      opener.current.focus({ preventScroll: true });
      opener.current = null;
    }
  }, [isOpen, submenuId]);

  return (
    <div
      className={classNames('sidebar-subpanel', {
        'is-open': isOpen,
      })}
      {...(!isOpen ? { inert: '' } : {})}
      aria-hidden={!isOpen}
      aria-label={title || undefined}
      role="group"
      tabIndex={-1}
      ref={panelRef}
    >
      <button
        type="button"
        className="sidebar-subpanel__back"
        aria-label="Back to main menu"
        onClick={() => closeSidebarSubmenu()}
        tabIndex={isOpen ? 0 : -1}
      >
        <Icon icon="chevron-left" iconSize={16} />
        <span className="sidebar-subpanel__back-text">{title}</span>
      </button>

      <div className="sidebar-subpanel__menu">
        {items.map((item, index) => (
          <SidebarSubmenuPanelItem key={index} item={item} tabbable={isOpen} />
        ))}
      </div>
    </div>
  );
}

/**
 * One row of the drilldown panel.
 *
 * Links render as real links so they can be opened in a new tab and so the
 * address bar means something; the bound `onClick` is deliberately not used
 * for them, because it pushes history itself and would stack a second entry
 * on top of the one the link already made, quietly breaking the back button.
 * Dialog rows have no address to go to, so they stay buttons.
 */
function SidebarSubmenuPanelItem({ item, tabbable }) {
  const { closeSidebarSubmenu } = useSidebarSubmnuActions();

  if (item.type === ISidebarMenuItemType.Group) {
    return <div className="sidebar-subpanel__label">{item.text}</div>;
  }

  if (item.type === ISidebarMenuItemType.Link) {
    return (
      <Link
        className="sidebar-subpanel__item"
        to={item.href}
        onClick={() => closeSidebarSubmenu()}
        tabIndex={tabbable ? 0 : -1}
      >
        {item.text}
      </Link>
    );
  }

  if (item.type === ISidebarMenuItemType.Dialog) {
    return (
      <button
        type="button"
        className="sidebar-subpanel__item"
        onClick={item.onClick}
        tabIndex={tabbable ? 0 : -1}
      >
        {item.text}
      </button>
    );
  }
  return null;
}
