import { describe, expect, it } from 'vitest';
import { claimDialogFor, expenseClaimKind, offersUseOfHome } from '../claims';

const ordinary = {
  id: 1,
  categories: [{ allowanceType: null, quantity: null }],
};
const mileage = {
  id: 2,
  categories: [{ allowanceType: 'car_van', quantity: 100 }],
};
const useOfHome = {
  id: 3,
  useOfHomeMonth: '2026-11',
  useOfHomeHours: 60,
  categories: [{ allowanceType: null }],
};

describe('expenseClaimKind', () => {
  it('tells a mileage claim, a use of home claim and an ordinary expense apart', () => {
    expect(expenseClaimKind(mileage)).toBe('mileage');
    expect(expenseClaimKind(useOfHome)).toBe('use_of_home');
    expect(expenseClaimKind(ordinary)).toBeNull();
    expect(expenseClaimKind({ id: 4 })).toBeNull();
  });
});

describe('claimDialogFor', () => {
  it('opens the mileage dialog in edit mode for a mileage claim', () => {
    expect(claimDialogFor(mileage)).toEqual({
      dialog: 'mileage-expense-form',
      payload: { expenseId: 2 },
    });
  });

  it('opens the use of home dialog in edit mode for a use of home claim', () => {
    expect(claimDialogFor(useOfHome)).toEqual({
      dialog: 'use-of-home-expense-form',
      payload: { expenseId: 3 },
    });
  });

  it('leaves an ordinary expense to the expense form', () => {
    expect(claimDialogFor(ordinary)).toBeNull();
  });
});

describe('offersUseOfHome', () => {
  it.each([
    ['sole_trader', true],
    ['partnership', true],
    ['limited_company', false],
    ['llp', false],
    [null, false],
    [undefined, false],
  ])('for a %s: %s', (businessType, offered) => {
    expect(offersUseOfHome(businessType)).toBe(offered);
  });
});
