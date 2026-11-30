// @ts-nocheck
import { Tabs, Tab } from '@blueprintjs/core';
import React from 'react';
import intl from 'react-intl-universal';
import styled from 'styled-components';
import { ProjectPurchasesTableRoot as ProjectPurchasesTable } from './ProjectPurchasesTable';
import { ProjectSalesTableRoot as ProjectSalesTable } from './ProjectSalesTable';
import { ProjectTasks } from './ProjectTasks';
import { ProjectTimeSheets } from './ProjectTimeSheets';

/**
 * Project detail tabs.
 * @returns
 */
export function ProjectDetailTabs() {
  return (
    <ProjectTabsContent>
      <Tabs
        animate={true}
        large={true}
        renderActiveTabPanelOnly={true}
        defaultSelectedTabId={'tasks'}
      >
        <Tab
          id="tasks"
          title={intl.get('project_details.label.tasks')}
          panel={<ProjectTasks />}
        />
        <Tab
          id="timesheet"
          title={intl.get('project_details.label.timesheet')}
          panel={<ProjectTimeSheets />}
        />
        <Tab
          id="purchases"
          title={intl.get('project_details.label.purchases')}
          panel={<ProjectPurchasesTable />}
        />
        <Tab
          id="sales"
          title={intl.get('project_details.label.sales')}
          panel={<ProjectSalesTable />}
        />
        <Tab id="journals" title={intl.get('project_details.label.journals')} />
      </Tabs>
    </ProjectTabsContent>
  );
}

const ProjectTabsContent = styled.div`
  min-width: 0;

  .bp4-tabs {
    .bp4-tab-list {
      padding: 0 20px;
      background-color: var(--color-paper-background);
      border-bottom: 1px solid var(--color-border-light);
      overflow-x: auto;
      overflow-y: hidden;
      scrollbar-width: none;

      &::-webkit-scrollbar {
        display: none;
      }

      > *:not(:last-child) {
        margin-right: 0;
      }

      &.bp4-large > .bp4-tab {
        font-size: 15px;
        font-weight: 400;
        color: var(--color-stewardry-muted);
        margin: 0 0.9rem;
        min-height: 44px;
        white-space: nowrap;

        &[aria-selected='true'],
        &:not([aria-disabled='true']):hover {
          color: var(--color-primary);
        }
      }
      .bp4-tab-indicator-wrapper .bp4-tab-indicator {
        height: 2px;
        bottom: -2px;
        background-color: var(--color-content-tab-active-border);
      }
    }
    .bp4-tab-panel {
      /* margin: 20px 32px; */
      /* margin: 20px; */
      /* margin-top: 20px;
      margin-bottom: 20px;
      padding: 0 25px; */
    }
  }
`;
