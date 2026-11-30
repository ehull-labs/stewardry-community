/*
 * The rules of the two seeded-account backfill migrations (#95, #97). The
 * migrations keep their own copy of the seeded mapping, so these pin it.
 */
import {
  BackfillAccount,
  planTaxCategoryBackfill,
} from './migrations/20261120173947_backfill_seeded_tax_categories';
import {
  DisallowableBackfillAccount,
  planDisallowableBackfill,
} from './migrations/20261120184621_backfill_seeded_disallowable_accounts';

const SEEDED = new Date('2025-01-01');

const account = (overrides: Partial<BackfillAccount>): BackfillAccount => ({
  id: 1,
  code: '40004',
  accountType: 'expense',
  taxCategory: null,
  seededAt: SEEDED,
  ...overrides,
});

describe('planTaxCategoryBackfill', () => {
  it('gives a sole trader’s seeded accounts their default tax categories', () => {
    const accounts = [
      account({ id: 1, code: '40004', accountType: 'expense' }), // Rent
      account({ id: 2, code: '50001', accountType: 'income' }), // Sales
      account({ id: 3, code: '40005', accountType: 'other-expense' }),
      account({ id: 4, code: '10001', accountType: 'bank' }), // no category
    ];

    expect(planTaxCategoryBackfill(accounts, 'sole_trader')).toEqual([
      { id: 1, taxCategory: 'premises_costs' },
      { id: 2, taxCategory: 'turnover' },
      { id: 3, taxCategory: 'other_expenses' },
    ]);
  });

  it('labels a partnership’s seeded accounts too', () => {
    expect(
      planTaxCategoryBackfill([account({ code: '40003' })], 'partnership'),
    ).toEqual([{ id: 1, taxCategory: 'office_costs' }]);
  });

  it('leaves an account that already has a tax category alone', () => {
    expect(
      planTaxCategoryBackfill(
        [account({ taxCategory: 'other_expenses' })],
        'sole_trader',
      ),
    ).toEqual([]);
  });

  it('leaves a seeded account whose type no longer matches the seed alone', () => {
    expect(
      planTaxCategoryBackfill(
        [account({ code: '40004', accountType: 'other-expense' })],
        'sole_trader',
      ),
    ).toEqual([]);
  });

  it('leaves an account the user added alone, whatever its code', () => {
    expect(
      planTaxCategoryBackfill([account({ seededAt: null })], 'sole_trader'),
    ).toEqual([]);
  });

  it.each(['limited_company', 'llp', null] as const)(
    'labels nothing for a business type of %s',
    (businessType) => {
      expect(planTaxCategoryBackfill([account({})], businessType)).toEqual([]);
    },
  );
});

const depreciation = (
  overrides: Partial<DisallowableBackfillAccount>,
): DisallowableBackfillAccount => ({
  id: 7,
  code: '40007',
  accountType: 'expense',
  taxCategory: 'depreciation',
  seededAt: SEEDED,
  disallowable: false,
  ...overrides,
});

describe('planDisallowableBackfill', () => {
  it.each([['sole_trader' as const], ['partnership' as const]])(
    'marks a %s’s seeded Depreciation account disallowable',
    (businessType) => {
      expect(
        planDisallowableBackfill(
          [depreciation({}), depreciation({ id: 4, code: '40004' })],
          businessType,
        ),
      ).toEqual([7]);
    },
  );

  it('leaves an account that is already disallowable alone', () => {
    expect(
      planDisallowableBackfill(
        [depreciation({ disallowable: true })],
        'sole_trader',
      ),
    ).toEqual([]);
  });

  it('leaves Depreciation alone when the user has given it another tax category', () => {
    expect(
      planDisallowableBackfill(
        [depreciation({ taxCategory: 'other_expenses' })],
        'sole_trader',
      ),
    ).toEqual([]);
    expect(
      planDisallowableBackfill(
        [depreciation({ taxCategory: null })],
        'sole_trader',
      ),
    ).toEqual([]);
  });

  it('leaves a Depreciation account whose type no longer matches the seed alone', () => {
    expect(
      planDisallowableBackfill(
        [depreciation({ accountType: 'other-expense' })],
        'sole_trader',
      ),
    ).toEqual([]);
  });

  it('leaves an account the user added with the same code alone', () => {
    expect(
      planDisallowableBackfill(
        [depreciation({ seededAt: null })],
        'sole_trader',
      ),
    ).toEqual([]);
  });

  it.each([
    ['limited_company' as const],
    ['llp' as const],
    [null],
    [undefined],
  ])('marks nothing for a %s', (businessType) => {
    expect(planDisallowableBackfill([depreciation({})], businessType)).toEqual(
      [],
    );
  });
});
