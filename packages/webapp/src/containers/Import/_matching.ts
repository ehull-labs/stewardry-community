import { lowerCase, set } from 'lodash';
import type { EntityColumn, SheetColumn } from './ImportFileProvider';

/**
 * Common bank statement headers (UK banks: Lloyds, Barclays, NatWest, HSBC,
 * Monzo, Starling, ...) keyed by the importable field `key`. Compared
 * case-insensitively after lodash `lowerCase`, and again after stripping
 * every non-letter, so "Amount (GBP)" matches "amount gbp".
 */
export const FIELD_HEADER_ALIASES: Record<string, string[]> = {
  date: [
    'transaction date',
    'posting date',
    'value date',
    'txn date',
    'date posted',
  ],
  paidIn: [
    'paid in',
    'money in',
    'credit',
    'credits',
    'credit amount',
    'in',
    'deposit',
    'deposits',
    'received',
  ],
  paidOut: [
    'paid out',
    'money out',
    'debit',
    'debits',
    'debit amount',
    'out',
    'withdrawal',
    'withdrawals',
    'spent',
  ],
  amount: [
    'value',
    'transaction amount',
    'net amount',
    'amount (gbp)',
    'amount gbp',
  ],
  description: [
    'transaction description',
    'details',
    'memo',
    'narrative',
    'particulars',
    'reference description',
    'transaction details',
  ],
  payee: ['name', 'counterparty', 'merchant', 'payee name'],
  referenceNo: [
    'reference',
    'ref',
    'reference no',
    'transaction reference',
    'cheque number',
    'check number',
    // Monzo puts the reference a payer typed in "Notes and #tags".
    'notes and #tags',
    'notes',
  ],
};

const lettersOnly = (value: string): string =>
  value.toLowerCase().replace(/[^a-z]/g, '');

const headersMatch = (sheetColumn: string, candidate: string): boolean =>
  lowerCase(sheetColumn) === lowerCase(candidate) ||
  lettersOnly(sheetColumn) === lettersOnly(candidate);

/**
 * Computes the initial mapping form values by matching entity field names
 * against sheet column headers (case-insensitive). Exact name matches win;
 * fields left unmatched then fall back to the header aliases of their key.
 * A sheet column is never assigned to more than one field. A matched signed
 * `amount` leaves `paidIn` / `paidOut` empty: the bank importer refuses a
 * row that has both (Monzo exports Amount as well as Money In / Money Out).
 */
export const getInitialDefaultValues = (
  entityColumns: EntityColumn[],
  sheetColumns: SheetColumn[],
): Record<string, string> => {
  const taken = new Set<string>();
  const matches = new Map<string, string>();

  const claim = (formKey: string, column: string | undefined) => {
    if (column === undefined || taken.has(column)) return;
    taken.add(column);
    matches.set(formKey, column);
  };
  const formKey = (groupKey: string, key: string) =>
    groupKey ? `${groupKey}.${key}` : key;

  // Pass 1: exact (case-insensitive) field name matches.
  entityColumns.forEach(({ fields, groupKey }) => {
    fields.forEach(({ key, name }) => {
      const _name = lowerCase(name);
      claim(
        formKey(groupKey, key),
        sheetColumns.find((column) => lowerCase(column) === _name),
      );
    });
  });
  // Pass 2: alias matches for fields still unmatched, in field order.
  entityColumns.forEach(({ fields, groupKey }) => {
    fields.forEach(({ key }) => {
      const _key = formKey(groupKey, key);
      if (matches.has(_key)) return;

      const aliases = FIELD_HEADER_ALIASES[key] ?? [];
      claim(
        _key,
        sheetColumns.find(
          (column) =>
            !taken.has(column) &&
            aliases.some((alias) => headersMatch(column, alias)),
        ),
      );
    });
  });

  entityColumns.forEach(({ groupKey }) => {
    if (!matches.has(formKey(groupKey, 'amount'))) return;
    matches.delete(formKey(groupKey, 'paidIn'));
    matches.delete(formKey(groupKey, 'paidOut'));
  });

  return entityColumns.reduce((acc, { fields, groupKey }) => {
    fields.forEach(({ key }) => {
      const _key = formKey(groupKey, key);
      set(acc, _key, matches.get(_key) ?? '');
    });
    return acc;
  }, {});
};
