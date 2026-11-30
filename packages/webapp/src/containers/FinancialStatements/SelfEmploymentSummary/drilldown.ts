import * as qs from 'qs';
import type { SummaryPeriod } from './period';
import type { AccountingBasis } from '../accountingBasis';

const GENERAL_LEDGER_PATH = '/financial-reports/general-ledger';

/** A summary figure that can open the General Ledger: a box or an account. */
export interface DrilldownFigure {
  /** The accounts summed into the figure. */
  accountIds: number[];
  /** The server's word that the General Ledger on them totals the same. */
  drillDown: boolean;
}

/**
 * The General Ledger behind a self-employment summary figure: filtered to the
 * figure's accounts, the summary's period and its basis, so the ledger's total
 * matches the figure. The General Ledger reads these from its URL
 * (`GeneralLedger/common.tsx`).
 *
 * Null when the server says the ledger would not match (it also lists the
 * accounts' sub-accounts, and one of them is summed elsewhere), and when the
 * figure has no accounts: the General Ledger reads an empty accounts filter
 * as every account.
 * @param {DrilldownFigure} figure
 * @param {SummaryPeriod} period
 * @param {AccountingBasis} basis
 * @returns {string | null}
 */
export const generalLedgerDrilldownUrl = (
  figure: DrilldownFigure,
  period: SummaryPeriod,
  basis: AccountingBasis,
): string | null => {
  if (!figure.drillDown || figure.accountIds.length === 0) return null;

  const search = qs.stringify(
    {
      fromDate: period.fromDate,
      toDate: period.toDate,
      basis,
      accountsIds: figure.accountIds,
    },
    { arrayFormat: 'repeat' },
  );
  return `${GENERAL_LEDGER_PATH}?${search}`;
};
