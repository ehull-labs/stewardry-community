/**
 * Whether a report counts income and costs when they are invoiced or billed
 * (accrual) or when the money moves (cash). On a ledger row, NULL means the
 * row belongs to both bases, such as a bank movement or a cash sale.
 */
export enum AccountingBasis {
  Cash = 'cash',
  Accrual = 'accrual',
}

/**
 * Narrows any value to a basis, or undefined when it is neither.
 */
export const parseAccountingBasis = (
  value: unknown,
): AccountingBasis | undefined =>
  value === AccountingBasis.Cash || value === AccountingBasis.Accrual
    ? (value as AccountingBasis)
    : undefined;
