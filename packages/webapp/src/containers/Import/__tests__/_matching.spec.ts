import { describe, expect, it } from 'vitest';
import { getInitialDefaultValues } from '../_matching';
import type { EntityColumn } from '../ImportFileProvider';

const bankTransactionColumns: EntityColumn[] = [
  {
    groupKey: '',
    groupLabel: '',
    fields: [
      { key: 'date', name: 'Date', required: true },
      { key: 'payee', name: 'Payee' },
      { key: 'description', name: 'Description' },
      { key: 'referenceNo', name: 'Reference No.' },
      { key: 'amount', name: 'Amount', required: true },
      { key: 'paidIn', name: 'Paid In' },
      { key: 'paidOut', name: 'Paid Out' },
    ],
  },
];

describe('getInitialDefaultValues', () => {
  it('maps Lloyds statement headers onto the bank transaction fields', () => {
    const sheetColumns = [
      'Transaction Date',
      'Transaction Type',
      'Sort Code',
      'Account Number',
      'Transaction Description',
      'Debit Amount',
      'Credit Amount',
      'Balance',
    ];

    expect(
      getInitialDefaultValues(bankTransactionColumns, sheetColumns),
    ).toEqual({
      date: 'Transaction Date',
      payee: '',
      description: 'Transaction Description',
      referenceNo: '',
      amount: '',
      paidIn: 'Credit Amount',
      paidOut: 'Debit Amount',
    });
  });

  it('maps Barclays statement headers (Memo, Amount) onto the fields', () => {
    const sheetColumns = [
      'Number',
      'Date',
      'Account',
      'Amount',
      'Subcategory',
      'Memo',
    ];

    expect(
      getInitialDefaultValues(bankTransactionColumns, sheetColumns),
    ).toEqual({
      date: 'Date',
      payee: '',
      description: 'Memo',
      referenceNo: '',
      amount: 'Amount',
      paidIn: '',
      paidOut: '',
    });
  });

  it('maps NatWest statement headers (Value) onto the fields', () => {
    const sheetColumns = [
      'Date',
      'Type',
      'Description',
      'Value',
      'Balance',
      'Account Name',
      'Account Number',
    ];

    expect(
      getInitialDefaultValues(bankTransactionColumns, sheetColumns),
    ).toEqual({
      date: 'Date',
      payee: '',
      description: 'Description',
      referenceNo: '',
      amount: 'Value',
      paidIn: '',
      paidOut: '',
    });
  });

  it('maps a Monzo export: Notes and #tags as the reference, Amount over Money In/Out', () => {
    const sheetColumns = [
      'Transaction ID',
      'Date',
      'Time',
      'Type',
      'Name',
      'Emoji',
      'Category',
      'Amount',
      'Currency',
      'Local amount',
      'Local currency',
      'Notes and #tags',
      'Address',
      'Receipt',
      'Description',
      'Category split',
      'Money Out',
      'Money In',
    ];

    expect(
      getInitialDefaultValues(bankTransactionColumns, sheetColumns),
    ).toEqual({
      date: 'Date',
      payee: 'Name',
      description: 'Description',
      referenceNo: 'Notes and #tags',
      amount: 'Amount',
      paidIn: '',
      paidOut: '',
    });
  });

  it('lets an exact field name win over an alias of an earlier field', () => {
    // "Reference" is an alias of referenceNo, but "Description" is an exact
    // name match so the description field must not steal "Reference".
    const sheetColumns = ['Date', 'Reference', 'Description', 'Amount'];

    const values = getInitialDefaultValues(
      bankTransactionColumns,
      sheetColumns,
    );

    expect(values.description).toBe('Description');
    expect(values.referenceNo).toBe('Reference');
  });

  it('never assigns one sheet column to two fields', () => {
    // "Amount" is the exact name of `amount`; it must not also be claimed by
    // a later field through an alias, and "Amount (GBP)" matches `amount`
    // only after stripping non-letters.
    const sheetColumns = ['Date', 'Amount (GBP)', 'Details'];

    const values = getInitialDefaultValues(
      bankTransactionColumns,
      sheetColumns,
    );

    expect(values.amount).toBe('Amount (GBP)');
    expect(values.description).toBe('Details');
    expect(new Set(Object.values(values).filter(Boolean)).size).toBe(
      Object.values(values).filter(Boolean).length,
    );
  });

  it('ignores headers with no name or alias match', () => {
    const sheetColumns = ['Balance', 'Sort Code'];

    expect(
      getInitialDefaultValues(bankTransactionColumns, sheetColumns),
    ).toEqual({
      date: '',
      payee: '',
      description: '',
      referenceNo: '',
      amount: '',
      paidIn: '',
      paidOut: '',
    });
  });
});
