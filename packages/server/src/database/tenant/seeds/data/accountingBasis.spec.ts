import { accountingBasisFor } from './accountingBasis';

describe('the accounting basis a new organisation starts on', () => {
  it.each([
    ['sole_trader', 'cash'],
    ['partnership', 'cash'],
    ['limited_company', 'accrual'],
    ['llp', 'accrual'],
    [null, 'accrual'],
  ] as const)('is %s → %s', (businessType, basis) => {
    expect(accountingBasisFor(businessType)).toBe(basis);
  });
});
