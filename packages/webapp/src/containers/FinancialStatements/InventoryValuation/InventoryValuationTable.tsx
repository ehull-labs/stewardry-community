import React from 'react';
import intl from 'react-intl-universal';
import styled from 'styled-components';
import { getReportRowTestId } from '../reportTestIds';
import { useInventoryValuationColumns } from './dynamicColumns';
import { useInventoryValuationContext } from './InventoryValuationProvider';
import { ReportDataTable, FinancialSheet } from '@/components';
import { TableStyle } from '@/constants';
import { tableRowTypesToClassnames } from '@/utils';

interface InventoryValuationTableProps {
  companyName: string;
}

/**
 * Inventory valuation data table.
 */
export function InventoryValuationTable({
  // #ownProps
  companyName,
}: InventoryValuationTableProps) {
  // Inventory valuation context.
  const { inventoryValuation } = useInventoryValuationContext();

  // Null-safe access for SDK opaque type.
  const table = inventoryValuation?.table;
  const meta = inventoryValuation?.meta;

  // Inventory valuation table columns.
  const columns = useInventoryValuationColumns();

  return (
    <InventoryValuationSheet
      companyName={companyName}
      sheetType={intl.get('inventory_valuation')}
      dateText={meta?.formattedDateRange ?? meta?.formattedAsDate}
    >
      <InventoryValuationDataTable
        columns={columns}
        data={table?.rows ?? []}
        expandable={true}
        expandToggleColumn={1}
        expandColumnSpace={1}
        sticky={true}
        rowClassNames={tableRowTypesToClassnames}
        rowTestId={getReportRowTestId('inventory-valuation')}
        styleName={TableStyle.Constrant}
        noResults={intl.get(
          'there_were_no_inventory_transactions_during_the_selected_date_range',
        )}
      />
    </InventoryValuationSheet>
  );
}

const InventoryValuationSheet = styled(FinancialSheet)`
  min-width: 850px;

  /*
   * The 850px keeps eight numeric columns legible, so it stays on a desktop.
   * On anything narrower the sheet has to give the width back and let the
   * table carry it, otherwise the columns past the fold cannot be reached at
   * all: every ancestor clips, so there is nothing left to scroll.
   */
  @media (max-width: 1023px) {
    min-width: 0;

    .bigcapital-datatable .table {
      min-width: 850px;
    }
  }
`;

const InventoryValuationDataTable = styled(ReportDataTable)`
  --color-table-text-color: #252a31;
  --color-table-total-text-color: #000;
  --color-table-total-border: #bbb;

  .bp4-dark & {
    --color-table-text-color: var(--color-light-gray1);
    --color-table-total-text-color: var(--color-light-gray4);
    --color-table-total-border: var(--color-dark-gray5);
  }

  .table {
    .tbody {
      .tr .td {
        border-bottom: 0;
        padding-top: 0.4rem;
        padding-bottom: 0.4rem;
        color: var(--color-table-text-color);
      }
      .tr.row_type--TOTAL .td {
        border-top: 1px solid var(--color-table-total-border);
        border-bottom: 3px double var(--color-table-total-border);
        font-weight: 500;
        color: var(--color-table-total-text-color);
      }
    }
  }
`;
