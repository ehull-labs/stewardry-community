// @ts-nocheck
import classNames from 'classnames';
import React from 'react';
import { CLASSES } from '@/constants/classes';

export default function PreferencesSidebarContainer({ children }) {
  return (
    <div
      className={classNames(
        CLASSES.PREFERENCES_PAGE_SIDEBAR,
        CLASSES.PREFERENCES_SIDEBAR,
      )}
    >
      <div className="preferences-sidebar__wrapper">
        <div className="preferences-sidebar__inner">{children}</div>
      </div>
    </div>
  );
}
