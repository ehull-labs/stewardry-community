import { describe, expect, it } from 'vitest';
import { expenseTaxAmount, expenseTotal } from '../expenseTax';

const taxRates = [
  { id: 1, rate: 20 },
  { id: 2, rate: 0 },
];

describe('expenseTaxAmount', () => {
  it('adds tax on top of exclusive lines', () => {
    expect(
      expenseTaxAmount(
        [
          { amount: 100, taxRateId: 1 },
          { amount: 50, taxRateId: 2 },
          { amount: 10, taxRateId: '' },
        ],
        taxRates,
        false,
      ),
    ).toBe(20);
  });

  it('takes tax out of inclusive lines', () => {
    expect(
      expenseTaxAmount([{ amount: 120, taxRateId: 1 }], taxRates, true),
    ).toBe(20);
  });
});

describe('expenseTotal', () => {
  it('is the lines plus their tax when exclusive', () => {
    expect(expenseTotal([{ amount: 100, taxRateId: 1 }], taxRates, false)).toBe(
      120,
    );
  });

  it('is the lines alone when inclusive', () => {
    expect(expenseTotal([{ amount: 120, taxRateId: 1 }], taxRates, true)).toBe(
      120,
    );
  });
});
