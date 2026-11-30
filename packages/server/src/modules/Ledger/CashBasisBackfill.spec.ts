import { sumBy } from 'lodash';
import {
  buildCashBasisBackfillRows,
  StoredLedgerRow,
} from './CashBasisBackfill';

const AR = 1;
const BANK = 3;
const SALES = 4;
const VAT = 5;
const EXCHANGE = 8;
const COST = 12;
const INVENTORY = 13;

const accounts = {
  controlAccountIds: new Set([AR]),
  exchangeAccountId: EXCHANGE,
};

// As knex reads them: decimals come back as strings.
const invoiceRows: StoredLedgerRow[] = [
  { id: 1, accountId: AR, debit: '1200.000', credit: '0.000', contactId: 50 },
  {
    id: 2,
    accountId: SALES,
    debit: '0.000',
    credit: '1000.000',
    indexGroup: 10,
  },
  {
    id: 3,
    accountId: VAT,
    debit: '0.000',
    credit: '200.000',
    indexGroup: 30,
    taxRateId: 1,
  },
  // Cost of sales stays on both bases and is not brought across.
  { id: 4, accountId: COST, debit: '400.000', credit: '0.000', costable: 1 },
  {
    id: 5,
    accountId: INVENTORY,
    debit: '0.000',
    credit: '400.000',
    costable: 1,
  },
].map((row) => ({
  referenceType: 'SaleInvoice',
  referenceId: 100,
  date: '2025-03-15',
  ...row,
}));

const paymentRows = (amount: number): StoredLedgerRow[] =>
  [
    { id: 10, accountId: BANK, debit: amount, credit: 0 },
    { id: 11, accountId: AR, debit: 0, credit: amount, contactId: 50 },
  ].map((row) => ({
    referenceType: 'PaymentReceive',
    referenceId: 200,
    transactionNumber: 'PAY-1',
    date: '2025-04-10',
    currencyCode: 'GBP',
    exchangeRate: 1,
    ...row,
  }));

const net = (rows: StoredLedgerRow[], accountId: number) =>
  sumBy(
    rows.filter((row) => row.accountId === accountId),
    (row) => Number(row.credit) - Number(row.debit),
  );

describe('buildCashBasisBackfillRows', () => {
  it('moves the paid share of the stored invoice to the payment', () => {
    const rows = buildCashBasisBackfillRows(
      {
        rows: paymentRows(600),
        documents: [{ rows: invoiceRows, paidAmount: 600, exchangeRate: 1 }],
      },
      accounts,
    );

    expect(rows.every((row) => row.basis === 'cash')).toBe(true);
    expect(rows.every((row) => row.referenceType === 'PaymentReceive')).toBe(
      true,
    );
    expect(rows.every((row) => row.date === '2025-04-10')).toBe(true);
    expect(rows.some((row) => row.id)).toBe(false);
    expect(net(rows, SALES)).toBeCloseTo(500);
    expect(net(rows, VAT)).toBeCloseTo(100);
    expect(net(rows, COST)).toBe(0);
    // They answer the shared bank row's £600 debit exactly.
    expect(sumBy(rows, (r) => (r.credit as number) - (r.debit as number))).toBe(
      600,
    );
  });

  it('keeps an amount applied to no invoice with the customer', () => {
    const rows = buildCashBasisBackfillRows(
      {
        rows: paymentRows(700),
        documents: [{ rows: invoiceRows, paidAmount: 600, exchangeRate: 1 }],
        unappliedNetCredit: 100,
      },
      accounts,
    );

    expect(net(rows, AR)).toBeCloseTo(100);
    expect(net(rows, EXCHANGE)).toBe(0);
    expect(sumBy(rows, (r) => (r.credit as number) - (r.debit as number))).toBe(
      700,
    );
  });

  it('books a foreign-currency difference to exchange gain or loss', () => {
    const usdInvoice = invoiceRows.map((row) => ({
      ...row,
      debit: Number(row.debit) * 0.8,
      credit: Number(row.credit) * 0.8,
    }));
    const rows = buildCashBasisBackfillRows(
      {
        rows: paymentRows(900),
        documents: [{ rows: usdInvoice, paidAmount: 1200, exchangeRate: 0.8 }],
      },
      accounts,
    );

    expect(net(rows, SALES)).toBeCloseTo(800);
    expect(net(rows, VAT)).toBeCloseTo(160);
    expect(net(rows, EXCHANGE)).toBeCloseTo(-60);
  });

  it('keeps the whole amount with the customer when the invoice has no rows', () => {
    const rows = buildCashBasisBackfillRows(
      {
        rows: paymentRows(600),
        documents: [{ rows: [], paidAmount: 600, exchangeRate: 1 }],
      },
      accounts,
    );

    expect(rows).toHaveLength(1);
    expect(net(rows, AR)).toBe(600);
  });

  it('writes nothing for a settlement with no bank row', () => {
    expect(
      buildCashBasisBackfillRows(
        {
          rows: [],
          documents: [{ rows: invoiceRows, paidAmount: 1, exchangeRate: 1 }],
        },
        accounts,
      ),
    ).toEqual([]);
  });
});
