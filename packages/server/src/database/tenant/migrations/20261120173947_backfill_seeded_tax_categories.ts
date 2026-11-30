/*
 * Gives an existing sole trader's or partnership's seeded accounts their
 * default tax category (#95), matched by seeded account code. An account is
 * labelled only when the seed wrote it, its code is one below, its type is
 * still the type it was seeded as, and it has no tax category yet.
 * Limited companies, LLPs and organisations without a business type are
 * untouched.
 *
 * It labels accounts only: no account is added or removed and no ledger line
 * changes, which ADR 0005 allows. Running it twice changes nothing. There is
 * no down: a category set here is indistinguishable from one the owner kept.
 *
 * The business type comes from the code that runs the migrations
 * (TenantMigrationContext). The mapping and the rules are copied here as they
 * stood when this migration was written, so a later change to the seeded
 * chart cannot change what it does to a database it has not run on yet.
 */
import type { TenantMigrationContext } from '../TenantMigrationContext';

/** The seeded accounts with a default tax category, as of 2026-11-20. */
const SEEDED_TAX_CATEGORIES: ReadonlyArray<
  [code: string, accountType: string, taxCategory: string]
> = [
  ['50001', 'income', 'turnover'],
  ['50002', 'income', 'turnover'],
  ['50003', 'income', 'turnover'],
  ['40008', 'other-income', 'turnover'],
  ['50004', 'other-income', 'other_business_income'],
  ['40010', 'other-income', 'other_business_income'],
  ['40002', 'cost-of-goods-sold', 'cost_of_goods'],
  ['40009', 'other-expense', 'cost_of_goods'],
  ['40004', 'expense', 'premises_costs'],
  ['40003', 'expense', 'office_costs'],
  ['40006', 'expense', 'financial_charges'],
  ['40007', 'expense', 'depreciation'],
  ['40011', 'other-expense', 'other_expenses'],
  ['40005', 'other-expense', 'other_expenses'],
  ['40012', 'expense', 'staff_costs'],
  ['40013', 'expense', 'travel'],
  ['40014', 'expense', 'repairs'],
  ['40015', 'expense', 'advertising'],
  ['40016', 'expense', 'interest'],
  ['40017', 'expense', 'bad_debts'],
  ['40018', 'expense', 'professional_fees'],
  ['40019', 'expense', 'use_of_home'],
];

export interface BackfillAccount {
  id: number;
  code: string | null;
  accountType: string;
  taxCategory: string | null;
  seededAt: Date | string | null;
}

/**
 * The tax category each unlabelled seeded account should get.
 * @param {BackfillAccount[]} accounts - Every account in the organisation.
 * @param {string | null | undefined} businessType
 * @returns {{ id: number; taxCategory: string }[]}
 */
export const planTaxCategoryBackfill = (
  accounts: BackfillAccount[],
  businessType: string | null | undefined,
): { id: number; taxCategory: string }[] => {
  if (businessType !== 'sole_trader' && businessType !== 'partnership') {
    return [];
  }
  const seeds = new Map(
    SEEDED_TAX_CATEGORIES.map(([code, accountType, taxCategory]) => [
      code,
      { accountType, taxCategory },
    ]),
  );
  return accounts.flatMap((account) => {
    const seed = account.code ? seeds.get(account.code) : undefined;

    return seed &&
      account.seededAt &&
      account.accountType === seed.accountType &&
      !account.taxCategory
      ? [{ id: account.id, taxCategory: seed.taxCategory }]
      : [];
  });
};

/** A column of a raw row, whichever way the connection's mapper cased it. */
const field = (row, snake: string) =>
  row[snake] ?? row[snake.replace(/_([a-z])/g, (_m, c) => c.toUpperCase())];

exports.up = async (knex, context?: TenantMigrationContext) => {
  const accounts = await knex('accounts')
    .whereNotNull('seeded_at')
    .whereNull('tax_category')
    .select('id', 'code', 'account_type', 'tax_category', 'seeded_at');
  // A new organisation's migrations run before its chart is seeded.
  if (accounts.length === 0) return;

  const labels = planTaxCategoryBackfill(
    accounts.map((a) => ({
      id: field(a, 'id'),
      code: field(a, 'code'),
      accountType: field(a, 'account_type'),
      taxCategory: field(a, 'tax_category'),
      seededAt: field(a, 'seeded_at'),
    })),
    context?.businessType,
  );
  for (const label of labels) {
    await knex('accounts')
      .where('id', label.id)
      .whereNull('tax_category')
      .update({ tax_category: label.taxCategory });
  }
};

exports.down = async () => {};
