// @ts-nocheck
import { Button } from '@blueprintjs/core';
import classNames from 'classnames';
import React, { useCallback } from 'react';
import intl from 'react-intl-universal';
import styled from 'styled-components';
import { useEditableItemsEntriesColumns } from './components';
import {
  ItemEntriesTableProvider,
  useItemEntriesTableContext,
} from './ItemEntriesTableProvider';
import { ItemsEntriesCards } from './ItemsEntriesCards';
import {
  useFetchItemRow,
  useComposeRowsOnEditTableCell,
  useComposeRowsOnRemoveTableRow,
  useComposeRowsOnNewRow,
} from './utils';
import { DataTableEditable } from '@/components';
import { useShowsVat } from '@/components/Organization';
import { CLASSES } from '@/constants/classes';
import { useAccounts } from '@/hooks/query';
import { useIsPhone } from '@/hooks/useMediaQuery';
import { useUncontrolled } from '@/hooks/useUncontrolled';
import { ItemEntry } from '@/interfaces/ItemEntries';

interface ItemsEntriesTableProps {
  initialValue?: ItemEntry;
  value?: ItemEntry[];
  onChange?: (entries: ItemEntry[]) => void;
  taxRates?: any[];
  minLinesNumber?: number;
  enableTaxRates?: boolean;
  items?: unknown[];
  itemType?: string;
  errors?: unknown;
  linesNumber?: number;
  currencyCode?: string;
  isInclusiveTax?: boolean;
  landedCost?: boolean;
  /**
   * Gives the lines an income account column, hidden until the user shows
   * it: on invoices, quotes, receipts and credit notes, whose free-text
   * lines are booked to it.
   */
  accountColumn?: boolean;
  /**
   * Under 640px, shows the lines as cards with a full-screen line editor
   * instead of the grid: on invoices, quotes, receipts and credit notes.
   */
  phoneCards?: boolean;
}

const SHOW_ACCOUNT_COLUMN_KEY = 'entries.showAccountColumn';

/** Whether this viewer last chose to show the account column. */
const readShowAccountColumn = (): boolean => {
  try {
    return window.localStorage.getItem(SHOW_ACCOUNT_COLUMN_KEY) === '1';
  } catch {
    return false;
  }
};

const writeShowAccountColumn = (show: boolean) => {
  try {
    window.localStorage.setItem(SHOW_ACCOUNT_COLUMN_KEY, show ? '1' : '0');
  } catch {
    // Storage blocked: the choice lasts until the page closes.
  }
};

/**
 * Items entries table.
 */
export function ItemsEntriesTable(props: ItemsEntriesTableProps) {
  const { value, initialValue, onChange } = props;
  // Not VAT registered: no tax rate column, whatever the form asks for.
  const showsVat = useShowsVat();

  const [localValue, handleChange] = useUncontrolled({
    value,
    initialValue,
    finalValue: [],
    onChange,
  });
  const [showAccountColumn, setShowAccountColumn] = React.useState(
    readShowAccountColumn,
  );
  const toggleAccountColumn = () => {
    writeShowAccountColumn(!showAccountColumn);
    setShowAccountColumn(!showAccountColumn);
  };
  const isPhone = useIsPhone();
  const showsCards = !!props.phoneCards && isPhone;
  // The phone line editor always offers the income account: there is no
  // column to hide.
  const showsAccountColumn =
    !!props.accountColumn && (showAccountColumn || showsCards);

  return (
    <ItemEntriesTableProvider
      value={{
        ...props,
        enableTaxRates: props.enableTaxRates && showsVat,
        showsAccountColumn,
        localValue,
        handleChange,
      }}
    >
      {showsCards ? <ItemEntriesCardsRoot /> : <ItemEntriesTableRoot />}
      {props.accountColumn && !showsCards && (
        <AccountColumnToggle>
          <Button
            small
            minimal
            onClick={toggleAccountColumn}
            data-testId="entries-account-column-toggle"
          >
            {showAccountColumn
              ? intl.get('item_entries.hide_account_column')
              : intl.get('item_entries.show_account_column')}
          </Button>
        </AccountColumnToggle>
      )}
    </ItemEntriesTableProvider>
  );
}

const AccountColumnToggle = styled.div`
  display: flex;
  justify-content: flex-end;
  padding-top: 6px;
`;

/**
 * The phone layout's cards, with the income accounts their editor offers.
 */
function ItemEntriesCardsRoot() {
  const { showsAccountColumn } = useItemEntriesTableContext();
  const { data: accounts } = useAccounts(undefined, {
    enabled: !!showsAccountColumn,
  });
  return <ItemsEntriesCards accounts={accounts} />;
}

/**
 * Items entries table logic.
 * @returns {JSX.Element}
 */
function ItemEntriesTableRoot() {
  const {
    localValue,
    defaultEntry,
    handleChange,
    items,
    errors,
    currencyCode,
    landedCost,
    taxRates,
    itemType,
    enableTaxRates,
    showsAccountColumn,
  } = useItemEntriesTableContext();

  // The income accounts a line can be booked to, once the column shows.
  const { data: accounts } = useAccounts(undefined, {
    enabled: !!showsAccountColumn,
  });

  // Editiable items entries columns.
  const columns = useEditableItemsEntriesColumns();

  const composeRowsOnEditCell = useComposeRowsOnEditTableCell();
  const composeRowsOnDeleteRow = useComposeRowsOnRemoveTableRow();
  const composeRowsOnNewRow = useComposeRowsOnNewRow();

  // Handle the fetch item row details.
  const { setItemRow, cellsLoading, isItemFetching } = useFetchItemRow({
    landedCost,
    itemType,
    enableTaxRates,
    notifyNewRow: (newRow, rowIndex) => {
      // Update the rate, description and quantity data of the row.
      const newRows = composeRowsOnNewRow(rowIndex, newRow, localValue);
      handleChange(newRows);
    },
  });
  // Handles the editor data update.
  const handleUpdateData = useCallback(
    (rowIndex, columnId, value) => {
      if (columnId === 'itemId') {
        setItemRow({ rowIndex, columnId, itemId: value });
      }
      const newRows = composeRowsOnEditCell(rowIndex, columnId, value);
      handleChange(newRows);
    },
    [localValue, defaultEntry, handleChange],
  );

  // Handle table rows removing by index.
  const handleRemoveRow = (rowIndex) => {
    const newRows = composeRowsOnDeleteRow(rowIndex);
    handleChange(newRows);
  };

  return (
    <DataTableEditable
      className={classNames(CLASSES.DATATABLE_EDITOR_ITEMS_ENTRIES)}
      columns={columns}
      data={localValue}
      sticky={true}
      progressBarLoading={isItemFetching}
      cellsLoading={isItemFetching}
      cellsLoadingCoords={cellsLoading}
      payload={{
        items,
        taxRates,
        accounts: accounts ?? [],
        errors: errors || [],
        updateData: handleUpdateData,
        removeRow: handleRemoveRow,
        autoFocus: ['itemId', 0],
        currencyCode,
      }}
    />
  );
}

ItemsEntriesTable.defaultProps = {
  defaultEntry: {
    index: 0,
    itemId: '',
    description: '',
    quantity: '',
    rate: '',
    discount: '',
  },
  initialEntries: [],
  taxRates: [],
  items: [],
  linesNumber: 1,
  minLinesNumber: 1,
  enableTaxRates: true,
};
