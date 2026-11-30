import { describe, expect, it } from 'vitest';
import {
  asksForTaxCategory,
  taxCategoryForRequest,
  taxCategoryOptions,
} from '../taxCategory';

describe('asksForTaxCategory', () => {
  it.each([
    ['sole_trader', 'expense'],
    ['sole_trader', 'other-expense'],
    ['sole_trader', 'cost-of-goods-sold'],
    ['sole_trader', 'income'],
    ['partnership', 'other-income'],
  ])('asks a %s for the tax category of a %s account', (businessType, type) => {
    expect(asksForTaxCategory(businessType, type)).toBe(true);
  });

  it.each([
    ['limited_company', 'expense'],
    ['llp', 'income'],
    [null, 'expense'],
    [undefined, 'expense'],
    ['sole_trader', 'bank'],
    ['sole_trader', 'fixed-asset'],
    ['partnership', 'equity'],
    ['sole_trader', ''],
  ])(
    'does not ask a %s for the tax category of a %s account',
    (businessType, type) => {
      expect(asksForTaxCategory(businessType, type)).toBe(false);
    },
  );
});

describe('taxCategoryOptions', () => {
  it('offers the income boxes for an income account', () => {
    expect(taxCategoryOptions('other-income').map((o) => o.key)).toEqual([
      'turnover',
      'other_business_income',
    ]);
  });

  it('offers every expense box, in HMRC order, for an expense account', () => {
    expect(taxCategoryOptions('expense').map((o) => o.key)).toEqual([
      'cost_of_goods',
      'construction_subcontractors',
      'staff_costs',
      'travel',
      'premises_costs',
      'repairs',
      'office_costs',
      'advertising',
      'interest',
      'financial_charges',
      'bad_debts',
      'professional_fees',
      'depreciation',
      'other_expenses',
      'use_of_home',
    ]);
  });

  it('names each option with its own intl key', () => {
    expect(taxCategoryOptions('income')[0].labelKey).toBe(
      'tax_category.turnover',
    );
  });

  it('offers nothing for a balance sheet account', () => {
    expect(taxCategoryOptions('bank')).toEqual([]);
  });
});

describe('taxCategoryForRequest', () => {
  it('sends the chosen category when the dialog asks for one', () => {
    expect(
      taxCategoryForRequest(
        { accountType: 'expense', taxCategory: 'travel' },
        'sole_trader',
      ),
    ).toEqual({ accountType: 'expense', taxCategory: 'travel' });
  });

  it('sends null to clear the category when none is chosen', () => {
    expect(
      taxCategoryForRequest(
        { accountType: 'expense', taxCategory: '' },
        'partnership',
      ),
    ).toEqual({ accountType: 'expense', taxCategory: null });
  });

  it('drops a category that does not fit the account type', () => {
    expect(
      taxCategoryForRequest(
        { accountType: 'income', taxCategory: 'travel' },
        'sole_trader',
      ),
    ).toEqual({ accountType: 'income', taxCategory: null });
  });

  it('sends no category when the dialog does not ask for one', () => {
    expect(
      taxCategoryForRequest(
        { accountType: 'expense', taxCategory: '' },
        'limited_company',
      ),
    ).toEqual({ accountType: 'expense' });
    expect(
      taxCategoryForRequest(
        { accountType: 'bank', taxCategory: 'travel' },
        'sole_trader',
      ),
    ).toEqual({ accountType: 'bank' });
  });
});
