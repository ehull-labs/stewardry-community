import { Ledger } from '@/modules/Ledger/Ledger';
import { TrialBalanceSheet } from './TrialBalanceSheet';

/**
 * The distinction this report has to keep: closing position versus movement.
 *
 * The fixture is deliberately TWO periods. A single-period ledger cannot fail
 * this test — cumulative and period movement are the same number in a first
 * year, which is exactly why the conflation survived unnoticed.
 */
const entry = (
  accountId: number,
  normal: string,
  credit: number,
  debit: number,
  date: string,
) => ({
  accountId,
  credit,
  debit,
  date,
  // The ledger mapper reads the joined account for its normal side.
  account: { accountNormal: normal },
});

const PRIOR_YEAR = [
  entry(1, 'credit', 100_000, 0, '2024-06-30'), // prior-year sales
  entry(2, 'debit', 0, 40_000, '2024-06-30'), // prior-year purchases
];
const THIS_YEAR = [
  entry(1, 'credit', 30_000, 0, '2025-06-30'), // this year's sales
  entry(2, 'debit', 0, 10_000, '2025-06-30'), // this year's purchases
];

const sheetWith = (cumulative: any[], period: any[]) => {
  const accounts = [
    {
      id: 1,
      parentAccountId: null,
      name: 'Sales',
      code: '4000',
      accountNormal: 'credit',
    },
    {
      id: 2,
      parentAccountId: null,
      name: 'Purchases',
      code: '5000',
      accountNormal: 'debit',
    },
  ];
  const repository: any = {
    accounts,
    accountsDepGraph: { dependenciesOf: () => [] },
    totalAccountsLedger: Ledger.fromTransactions(cumulative as any),
    periodAccountsLedger: Ledger.fromTransactions(period as any),
  };
  return new TrialBalanceSheet(
    { fromDate: '2025-04-01', toDate: '2026-03-31', numberFormat: {} } as any,
    repository,
    { baseCurrency: 'GBP', dateFormat: 'DD MMM YYYY' } as any,
  );
};

describe('closing position versus period movement', () => {
  const cumulative = [...PRIOR_YEAR, ...THIS_YEAR];

  it('reports the closing figure cumulatively, as a trial balance should', () => {
    const sheet: any = sheetWith(cumulative, THIS_YEAR);

    // Sales since inception: 100,000 + 30,000.
    expect(sheet.getClosingAccountCredit(1)).toBe(130_000);
  });

  it('reports movement bounded by the period, not since inception', () => {
    const sheet: any = sheetWith(cumulative, THIS_YEAR);

    // Only this year's 30,000 — the prior year is not this year's turnover.
    expect(sheet.getPeriodAccountCredit(1)).toBe(30_000);
    expect(sheet.getPeriodAccountDebit(2)).toBe(10_000);
  });

  it('keeps the two apart on the same row', () => {
    const sheet: any = sheetWith(cumulative, THIS_YEAR);
    const row = sheet.accountTransformer({
      id: 1,
      parentAccountId: null,
      name: 'Sales',
      code: '4000',
      accountNormal: 'credit',
    } as any);

    expect(row.credit).toBe(130_000); // closing, cumulative
    expect(row.periodCredit).toBe(30_000); // movement, this period
    // A caller reading the wrong one would overstate turnover by 100,000,
    // which is the defect this row shape exists to prevent.
    expect(row.credit).not.toBe(row.periodCredit);
    expect(row.periodMovement).toBe(-30_000); // debit less credit
  });

  it('agrees in a first year, which is why this needed two periods to catch', () => {
    // Same ledger for both: a company with no prior year.
    const sheet: any = sheetWith(THIS_YEAR, THIS_YEAR);

    expect(sheet.getClosingAccountCredit(1)).toBe(
      sheet.getPeriodAccountCredit(1),
    );
  });
});
