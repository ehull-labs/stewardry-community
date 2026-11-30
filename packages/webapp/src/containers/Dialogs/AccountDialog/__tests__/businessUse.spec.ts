import { describe, expect, it } from 'vitest';
import {
  asksForBusinessUse,
  businessUseForRequest,
  warnsOfEarlierTaxYears,
} from '../businessUse';

describe('asksForBusinessUse', () => {
  it.each([
    ['sole_trader', 'expense'],
    ['sole_trader', 'other-expense'],
    ['partnership', 'cost-of-goods-sold'],
  ])('asks a %s about a %s account', (businessType, accountType) => {
    expect(asksForBusinessUse(businessType, accountType)).toBe(true);
  });

  it.each([
    ['limited_company', 'expense'],
    ['llp', 'expense'],
    [null, 'expense'],
    ['sole_trader', 'income'],
    ['sole_trader', 'other-income'],
    ['sole_trader', 'bank'],
    ['sole_trader', ''],
  ])('does not ask a %s about a %s account', (businessType, accountType) => {
    expect(asksForBusinessUse(businessType, accountType)).toBe(false);
  });
});

describe('businessUseForRequest', () => {
  it('sends disallowable and a whole business use percentage when the dialog asks', () => {
    expect(
      businessUseForRequest(
        {
          accountType: 'expense',
          disallowable: false,
          businessUsePercent: '70',
        },
        'sole_trader',
      ),
    ).toEqual({
      accountType: 'expense',
      disallowable: false,
      businessUsePercent: 70,
    });
  });

  it('sends 100% when the percentage is left blank', () => {
    expect(
      businessUseForRequest(
        { accountType: 'expense', disallowable: true, businessUsePercent: '' },
        'partnership',
      ),
    ).toEqual({
      accountType: 'expense',
      disallowable: true,
      businessUsePercent: 100,
    });
  });

  it('sends neither when the dialog does not ask', () => {
    expect(
      businessUseForRequest(
        { accountType: 'income', disallowable: true, businessUsePercent: 50 },
        'sole_trader',
      ),
    ).toEqual({ accountType: 'income' });
    expect(
      businessUseForRequest(
        {
          accountType: 'expense',
          disallowable: false,
          businessUsePercent: 100,
        },
        'limited_company',
      ),
    ).toEqual({ accountType: 'expense' });
  });
});

describe('warnsOfEarlierTaxYears', () => {
  it('warns when an existing account’s business use percentage changes', () => {
    expect(warnsOfEarlierTaxYears(100, 70)).toBe(true);
    expect(warnsOfEarlierTaxYears(70, '50')).toBe(true);
  });

  it('does not warn while it is unchanged', () => {
    expect(warnsOfEarlierTaxYears(70, 70)).toBe(false);
    expect(warnsOfEarlierTaxYears(70, '70')).toBe(false);
    expect(warnsOfEarlierTaxYears(100, '')).toBe(false);
  });

  it('does not warn for a new account', () => {
    expect(warnsOfEarlierTaxYears(undefined, 70)).toBe(false);
  });
});
