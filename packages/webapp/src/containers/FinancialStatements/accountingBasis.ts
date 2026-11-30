/**
 * The basis a report is read on: accrual counts income and costs when they
 * are invoiced or billed, cash when the money moves.
 */
export type AccountingBasis = 'cash' | 'accrual';

/**
 * Narrows any value to a basis, or undefined when it is neither.
 */
export const parseAccountingBasis = (
  value: unknown,
): AccountingBasis | undefined =>
  value === 'cash' || value === 'accrual' ? value : undefined;

/**
 * The basis a report opens on before the reader picks one. Left unset, so
 * the server reads the organisation's accounting basis setting: this keeps
 * the basis apart from the report's period defaults.
 */
export const DEFAULT_REPORT_BASIS = undefined as AccountingBasis | undefined;

/**
 * The basis the report header shows as chosen: the one in the report query,
 * else the organisation's, else accrual.
 */
export const getSelectedReportBasis = (
  queryBasis: unknown,
  organisationBasis: unknown,
): AccountingBasis =>
  parseAccountingBasis(queryBasis) ??
  parseAccountingBasis(organisationBasis) ??
  'accrual';
