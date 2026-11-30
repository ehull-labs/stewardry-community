// @ts-nocheck
import { Icon, Intent } from '@blueprintjs/core';
import React from 'react';
import { useIsSidebarMenuItemActive } from './hooks';
import { MenuItem } from '@/components';
import { ISidebarMenuItemType } from '@/containers/Dashboard/Sidebar/interfaces';
import { useSidebarSubmenu } from '@/hooks/state';
import { useIsCompactShell } from '@/hooks/useMediaQuery';

/**
 * Sidebar menu item.
 * @returns {JSX.Element}
 */
function SidebarMenuItem({ item, index }) {
  // Detarmine whether the item is active.
  const isActive = useIsSidebarMenuItemActive(item);
  const isCompact = useIsCompactShell();
  const { isOpen, submenuId } = useSidebarSubmenu();
  const isLink = item.type === ISidebarMenuItemType.Link;
  const isOverlay = item.type === ISidebarMenuItemType.Overlay;

  /*
   * On a wide screen the flyout appears next to the item, which is its own
   * explanation. In the drawer the children replace what you are looking at,
   * so the row has to say beforehand that it leads somewhere rather than
   * going somewhere.
   */
  const leadsToSubmenu =
    isCompact && item.type === ISidebarMenuItemType.Overlay;

  return (
    <MenuItem
      key={index}
      tagName={isLink && !item.disabled ? 'a' : 'button'}
      href={isLink && !item.disabled ? item.href : undefined}
      type={isLink ? undefined : 'button'}
      aria-current={isLink && isActive ? 'page' : undefined}
      aria-expanded={
        isOverlay ? isOpen && submenuId === item.overlayId : undefined
      }
      data-sidebar-submenu={isOverlay ? item.overlayId : undefined}
      text={item.text}
      disabled={item.disabled}
      dropdownType={item.dropdownType || 'collapse'}
      onClick={item.disabled ? undefined : item.onClick}
      active={isActive}
      intent={Intent.NONE}
      labelElement={
        leadsToSubmenu ? <Icon icon="chevron-right" iconSize={14} /> : undefined
      }
    />
  );
}

SidebarMenuItem.ItemTypes = [
  ISidebarMenuItemType.Link,
  ISidebarMenuItemType.Overlay,
  ISidebarMenuItemType.Dialog,
];

/**
 * Detarmines which sidebar menu item type should display.
 * @returns {JSX.Element}
 */
function SidebarMenuItemComposer({ item, index }) {
  // Link item type.
  return SidebarMenuItem.ItemTypes.indexOf(item.type) !== -1 ? (
    <SidebarMenuItem item={item} index={index} />
  ) : // Group item type.
  item.type === ISidebarMenuItemType.Group ? (
    <li className="bp4-menu-item-labeler">{item.text}</li>
  ) : null;
}

/**
 * Sidebar menu.
 * @returns {JSX.Element}
 */
export function SidebarMenu({ menu }) {
  return (
    <nav aria-label="Main navigation">
      <ul className="bp4-menu sidebar-menu">
        {menu.map((item, index) => (
          <SidebarMenuItemComposer key={index} index={index} item={item} />
        ))}
      </ul>
    </nav>
  );
}
