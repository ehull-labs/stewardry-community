import React, { useMemo } from 'react';
import intl from 'react-intl-universal';
import styled from 'styled-components';
import { getReportRowTestId } from '../reportTestIds';
import { useJournalSheetColumns } from './dynamicColumns';
import { useJournalSheetContext } from './JournalProvider';
import {
  ReportDataTable,
  FinancialSheet,
  TableFastCell,
  TableVirtualizedListRows,
} from '@/components';
import { TableStyle } from '@/constants';
import { defaultExpanderReducer, tableRowTypesToClassnames } from '@/utils';

interface JournalTableProps {
  companyName: string;
}

/**
 * Journal sheet table.
 * @returns {JSX.Element}
 */
export function JournalTable({ companyName }: JournalTableProps) {
  // Journal sheet context.
  const { journalSheet } = useJournalSheetContext();

  const table = (journalSheet as any)?.table;
  const meta = (journalSheet as any)?.meta;
  const query = (journalSheet as any)?.query;

  // Retrieves the journal table columns.
  const columns = useJournalSheetColumns();

  // Default expanded rows of general journal table.
  const expandedRows = useMemo(() => defaultExpanderReducer([], 1), []);

  return (
    <FinancialSheet
      companyName={companyName}
      sheetType={intl.get('journal_sheet')}
      dateText={meta?.formattedDateRange ?? meta?.formattedAsDate}
      basis={query?.basis}
      fullWidth={true}
    >
      <JournalDataTable
        columns={columns}
        data={table?.rows}
        rowClassNames={tableRowTypesToClassnames}
        rowTestId={getReportRowTestId('journal')}
        noResults={intl.get(
          'this_report_does_not_contain_any_data_between_date_period',
        )}
        expanded={expandedRows}
        sticky={true}
        TableRowsRenderer={TableVirtualizedListRows}
        // #TableVirtualizedListRows props.
        vListrowHeight={28}
        vListOverscanRowCount={2}
        TableCellRenderer={TableFastCell}
        id={'journal'}
        styleName={TableStyle.Constrant}
      />
    </FinancialSheet>
  );
}

const JournalDataTable = styled(ReportDataTable)`
  /*
   * These were raw palette greys — #d3d8de and #edeff2 — which are the same
   * value in both themes, so they were never light-theme colours at all. On
   * cream they read at about 1.1:1: the whole Journal report was there and
   * unreadable. The stewardry tokens are defined per theme, so one
   * declaration is correct in both.
   */
  --color-table-text-color: var(--color-stewardry-text);
  --color-table-total-text-color: var(--color-stewardry-ink);
  --color-table-border-color: var(--color-stewardry-line-soft);
  --color-table-total-border-color: var(--color-table-border-color);

  .table {
    .tbody {
      .tr:not(.no-results) .td {
        padding: 0.3rem 0.4rem;
        color: var(--color-table-text-color);
        border-bottom-color: transparent;
        border-left: 1px solid var(--color-table-border-color);
        min-height: 28px;

        &:first-of-type {
          border-left: 0;
        }
      }
      .tr:not(.no-results):last-child {
        .td {
          border-bottom: 1px solid var(--color-table-total-border-color);
        }
      }
      .tr.row_type--TOTAL {
        font-weight: 600;
        color: var(--color-table-total-text-color);
      }
      .tr:not(.no-results) {
        height: 28px;
      }
    }
  }
`;
