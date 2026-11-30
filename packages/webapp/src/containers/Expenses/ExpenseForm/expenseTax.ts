import { sumBy } from 'lodash';

type TaxableLine = { amount: string | number; taxRateId?: string | number };
type TaxRate = { id: number; rate: number };

const lineTax = (
  line: TaxableLine,
  taxRates: TaxRate[],
  isInclusiveTax: boolean,
): number => {
  const rate = taxRates.find((t) => t.id === Number(line.taxRateId))?.rate ?? 0;
  const amount = Number(line.amount) || 0;

  return isInclusiveTax
    ? (amount * rate) / (100 + rate)
    : (amount * rate) / 100;
};

/**
 * The tax on the expense lines, worked out as the server does.
 */
export const expenseTaxAmount = (
  lines: TaxableLine[],
  taxRates: TaxRate[],
  isInclusiveTax: boolean,
): number => sumBy(lines, (line) => lineTax(line, taxRates, isInclusiveTax));

/**
 * What the expense pays: the lines, plus their tax unless they include it.
 */
export const expenseTotal = (
  lines: TaxableLine[],
  taxRates: TaxRate[],
  isInclusiveTax: boolean,
): number => {
  const subtotal = sumBy(lines, (line) => Number(line.amount) || 0);

  return isInclusiveTax
    ? subtotal
    : subtotal + expenseTaxAmount(lines, taxRates, false);
};
