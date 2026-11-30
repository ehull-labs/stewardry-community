// @ts-nocheck
/*
 * Phone layout for sales document lines (#120). Under 640px the lines grid
 * of an invoice, quote, receipt or credit note shows as cards; tapping one
 * opens a full-screen line editor with the grid row's own fields.
 *
 * The editor works on a copy of the line and, on Done, writes it back with
 * the grid's own row composition (totals, tax rate and tax amount), so the
 * form's entries, totals and validation behave as they do on the grid.
 */
import {
  Button,
  Classes,
  Drawer,
  Intent,
  Position,
  Spinner,
} from '@blueprintjs/core';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import intl from 'react-intl-universal';
import styled from 'styled-components';
import { useEditableItemsEntriesColumns } from './components';
import { useItemEntriesTableContext } from './ItemEntriesTableProvider';
import { cardLineIndexes, lineCardSummary, newLineIndex } from './lineCard';
import {
  calcItemEntryTotal,
  useComposeRowsOnNewRow,
  useComposeRowsOnRemoveTableRow,
  useFetchItemRow,
} from './utils';
import { formattedAmount } from '@/utils';

/** The grid columns the line editor shows, in the editor's order. */
const EDITOR_FIELDS = [
  'itemId',
  'description',
  'quantity',
  'rate',
  'discount',
  'taxRateId',
  'sellAccountId',
];

/** The editor's label for each field. */
const fieldLabel = (fieldId: string) =>
  ({
    itemId: intl.get('product_and_service'),
    description: intl.get('description'),
    quantity: intl.get('quantity'),
    rate: intl.get('rate'),
    discount: intl.get('discount'),
    taxRateId: intl.get('item_entries.tax_rate'),
    sellAccountId: intl.get('item_entries.income_account'),
  })[fieldId];

/** Which line the editor has open: an existing line's index, or a new line. */
type EditorTarget = { rowIndex: number | null } | null;

/**
 * The lines of a sales document as cards, with "Add line" below them.
 */
export function ItemsEntriesCards({ accounts }) {
  const {
    localValue,
    defaultEntry,
    handleChange,
    items,
    taxRates,
    errors,
    currencyCode,
    enableTaxRates,
  } = useItemEntriesTableContext();

  const [target, setTarget] = useState<EditorTarget>(null);
  const composeRowsOnNewRow = useComposeRowsOnNewRow();
  const composeRowsOnDeleteRow = useComposeRowsOnRemoveTableRow();

  const lines = localValue ?? [];
  const indexes = cardLineIndexes(lines);
  const context = { items, taxRates, currencyCode, showsTax: enableTaxRates };

  // Writes the edited line back through the grid's row composition.
  const handleSave = (draft) => {
    const rowIndex = target?.rowIndex ?? newLineIndex(lines);
    const rows =
      rowIndex < lines.length ? lines : [...lines, { ...defaultEntry }];
    handleChange(composeRowsOnNewRow(rowIndex, draft, rows));
    setTarget(null);
  };

  const handleRemove = () => {
    if (target?.rowIndex != null) {
      handleChange(composeRowsOnDeleteRow(target.rowIndex));
    }
    setTarget(null);
  };

  return (
    <CardsRoot data-testId="entries-cards">
      {indexes.length === 0 && (
        <EmptyLines>{intl.get('item_entries.no_lines')}</EmptyLines>
      )}
      {indexes.map((rowIndex, position) => {
        const summary = lineCardSummary(lines[rowIndex], context);
        const hasError = !!errors?.[rowIndex];
        const title = summary.title || intl.get('item_entries.untitled_line');
        const quantityRate = summary.discount
          ? `${summary.quantityRate} ${intl.get('item_entries.less_discount', {
              discount: summary.discount,
            })}`
          : summary.quantityRate;

        return (
          <LineCard
            key={rowIndex}
            type="button"
            data-testId="entries-card"
            data-error={hasError ? 'true' : undefined}
            aria-label={intl.get('item_entries.edit_line_label', {
              number: position + 1,
              title,
              quantityRate,
              amount: summary.amount,
            })}
            onClick={() => setTarget({ rowIndex })}
          >
            <LineCardTop>
              <LineCardTitle>{title}</LineCardTitle>
              <LineCardAmount>{summary.amount}</LineCardAmount>
            </LineCardTop>
            <LineCardMeta>
              <span>{quantityRate}</span>
              {summary.tax && <span>{summary.tax}</span>}
            </LineCardMeta>
            {hasError && (
              <LineCardError>
                {intl.get('item_entries.line_has_errors')}
              </LineCardError>
            )}
          </LineCard>
        );
      })}
      <Button
        icon="plus"
        fill
        large
        onClick={() => setTarget({ rowIndex: null })}
        data-testId="entries-add-line"
      >
        {intl.get('item_entries.add_line')}
      </Button>

      <ItemEntryEditor
        isOpen={!!target}
        // A fresh editor per line, so its copy starts from that line.
        key={target ? String(target.rowIndex) : 'closed'}
        rowIndex={target?.rowIndex ?? null}
        line={target?.rowIndex != null ? lines[target.rowIndex] : defaultEntry}
        accounts={accounts}
        onSave={handleSave}
        onRemove={handleRemove}
        onCancel={() => setTarget(null)}
      />
    </CardsRoot>
  );
}

/**
 * The full-screen line editor. Blueprint's Drawer keeps focus inside it and
 * closes on Escape.
 */
function ItemEntryEditor({
  isOpen,
  rowIndex,
  line,
  accounts,
  onSave,
  onRemove,
  onCancel,
}) {
  const { items, taxRates, errors, currencyCode, landedCost, itemType } =
    useItemEntriesTableContext();
  const { enableTaxRates } = useItemEntriesTableContext();
  const columns = useEditableItemsEntriesColumns();

  const [draft, setDraft] = useState(() => ({ ...line }));
  // The latest copy, for Done pressed straight after a field that saves on
  // blur.
  const draftRef = useRef(draft);
  const updateDraft = useCallback((changes) => {
    draftRef.current = { ...draftRef.current, ...changes };
    setDraft(draftRef.current);
  }, []);

  // Choosing an item fills in its rate, description, tax rate and account,
  // as it does on the grid.
  const notifyNewRow = useCallback(
    (newRow) => updateDraft(newRow),
    [updateDraft],
  );
  const { setItemRow, isItemFetching } = useFetchItemRow({
    landedCost,
    itemType,
    enableTaxRates,
    notifyNewRow,
  });

  const editorIndex = rowIndex ?? -1;
  const updateData = useCallback(
    (_index, columnId, value) => {
      updateDraft({ [columnId]: value });
      if (columnId === 'itemId') {
        setItemRow({ rowIndex: editorIndex, columnId, itemId: value });
      }
    },
    [updateDraft, setItemRow, editorIndex],
  );

  const fields = useMemo(
    () =>
      EDITOR_FIELDS.map((fieldId) =>
        columns.find((c) => (c.id ?? c.accessor) === fieldId),
      ).filter(Boolean),
    [columns],
  );
  const payload = {
    items,
    taxRates,
    accounts: accounts ?? [],
    errors: rowIndex != null ? errors || [] : [],
    updateData,
    currencyCode,
  };
  const amount = calcItemEntryTotal(draft.discount, draft.quantity, draft.rate);
  const isNew = rowIndex == null;

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onCancel}
      position={Position.RIGHT}
      size="100%"
      title={
        isNew
          ? intl.get('item_entries.new_line')
          : intl.get('item_entries.edit_line')
      }
      canOutsideClickClose={false}
      className="entries-line-editor"
    >
      <EditorBody
        className={Classes.DRAWER_BODY}
        data-testId="entries-line-editor"
      >
        {fields.map((column) => {
          const id = column.id ?? column.accessor;
          const Cell = column.Cell;
          const labelId = `entries-line-editor-${id}`;
          return (
            <EditorField
              key={id}
              role="group"
              aria-labelledby={labelId}
              data-testId={`entries-line-editor-${id}`}
            >
              <EditorLabel id={labelId}>{fieldLabel(id)}</EditorLabel>
              <Cell
                row={{ index: editorIndex, original: draft }}
                column={{ ...column, id }}
                cell={{ value: draft[id] }}
                payload={payload}
              />
            </EditorField>
          );
        })}
        <EditorAmount>
          <span>{intl.get('amount')}</span>
          <strong data-testId="entries-line-editor-amount">
            {isItemFetching ? (
              <Spinner size={16} />
            ) : (
              formattedAmount(amount, currencyCode)
            )}
          </strong>
        </EditorAmount>
      </EditorBody>
      <EditorFooter className={Classes.DRAWER_FOOTER}>
        {!isNew && (
          <Button
            minimal
            intent={Intent.DANGER}
            onClick={onRemove}
            data-testId="entries-line-editor-remove"
          >
            {intl.get('item_entries.remove_row')}
          </Button>
        )}
        <EditorActions>
          <Button onClick={onCancel}>{intl.get('cancel')}</Button>
          <Button
            intent={Intent.PRIMARY}
            disabled={isItemFetching}
            onClick={() => onSave(draftRef.current)}
            data-testId="entries-line-editor-done"
          >
            {intl.get('done')}
          </Button>
        </EditorActions>
      </EditorFooter>
    </Drawer>
  );
}

const CardsRoot = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const EmptyLines = styled.p`
  margin: 0;
  padding: 12px 0;
  color: var(--color-stewardry-muted);
`;

const LineCard = styled.button`
  display: block;
  width: 100%;
  padding: 12px 14px;
  text-align: left;
  font: inherit;
  color: inherit;
  background: var(--color-card-background);
  border: 1px solid var(--color-card-border, var(--color-stewardry-line-soft));
  border-radius: 6px;
  cursor: pointer;

  &[data-error='true'] {
    border-color: var(--color-danger);
  }
  &:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 1px;
  }
`;

const LineCardTop = styled.span`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
`;

const LineCardTitle = styled.span`
  font-weight: 600;
  overflow-wrap: anywhere;
`;

const LineCardAmount = styled.span`
  font-weight: 600;
  white-space: nowrap;
`;

const LineCardMeta = styled.span`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px 12px;
  margin-top: 4px;
  font-size: 13px;
  color: var(--color-stewardry-muted);
`;

const LineCardError = styled.span`
  display: block;
  margin-top: 4px;
  font-size: 13px;
  color: var(--color-danger);
`;

const EditorBody = styled.div`
  padding: 16px;
  overflow-y: auto;

  .bp4-form-group {
    margin-bottom: 0;
  }
`;

const EditorField = styled.div`
  margin-bottom: 14px;
`;

const EditorLabel = styled.div`
  margin-bottom: 4px;
  font-weight: 500;
`;

const EditorAmount = styled.div`
  display: flex;
  justify-content: space-between;
  padding-top: 8px;
  border-top: 1px solid var(--color-stewardry-line-soft);
`;

const EditorFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: calc(10px + env(safe-area-inset-bottom));
`;

const EditorActions = styled.div`
  display: flex;
  gap: 8px;
  margin-left: auto;
`;
