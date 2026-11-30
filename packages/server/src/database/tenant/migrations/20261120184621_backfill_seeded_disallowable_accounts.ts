/*
 * Marks an existing sole trader's or partnership's seeded Depreciation
 * account disallowable, as a new organisation's chart starts (#97): HMRC
 * replaces depreciation with capital allowances. Only an account the seed
 * wrote, whose type is still the seeded one and whose tax category is still
 * the seeded default, so a user who has re-categorised it is left alone.
 * Limited companies, LLPs and organisations without a business type are
 * untouched.
 *
 * It changes only what the self-employment summary reports as disallowable:
 * no account is added or removed and no ledger line changes, which ADR 0005
 * allows. Running it twice changes nothing. There is no down: a flag set
 * here is indistinguishable from one the owner set.
 *
 * The business type comes from the code that runs the migrations
 * (TenantMigrationContext). The seeded account and the rules are copied here
 * as they stood when this migration was written, so a later change to the
 * seeded chart cannot change what it does to a database it has not run on.
 */
import type { TenantMigrationContext } from '../TenantMigrationContext';

/** The seeded accounts disallowable by default, as of 2026-11-20. */
const SEEDED_DISALLOWABLE: ReadonlyArray<
  [code: string, accountType: string, taxCategory: string]
> = [['40007', 'expense', 'depreciation']];

export interface DisallowableBackfillAccount {
  id: number;
  code: string | null;
  accountType: string;
  taxCategory: string | null;
  seededAt: Date | string | null;
  disallowable: boolean;
}

/**
 * The seeded accounts that should be marked disallowable.
 * @param {DisallowableBackfillAccount[]} accounts - Every account in the organisation.
 * @param {string | null | undefined} businessType
 * @returns {number[]} The IDs of the accounts to mark.
 */
export const planDisallowableBackfill = (
  accounts: DisallowableBackfillAccount[],
  businessType: string | null | undefined,
): number[] => {
  if (businessType !== 'sole_trader' && businessType !== 'partnership') {
    return [];
  }
  return accounts.flatMap((account) =>
    SEEDED_DISALLOWABLE.some(
      ([code, accountType, taxCategory]) =>
        account.code === code &&
        account.accountType === accountType &&
        account.taxCategory === taxCategory,
    ) &&
    account.seededAt &&
    !account.disallowable
      ? [account.id]
      : [],
  );
};

/** A column of a raw row, whichever way the connection's mapper cased it. */
const field = (row, snake: string) =>
  row[snake] ?? row[snake.replace(/_([a-z])/g, (_m, c) => c.toUpperCase())];

exports.up = async (knex, context?: TenantMigrationContext) => {
  const accounts = await knex('accounts')
    .whereNotNull('seeded_at')
    .select(
      'id',
      'code',
      'account_type',
      'tax_category',
      'seeded_at',
      'disallowable',
    );
  // A new organisation's migrations run before its chart is seeded.
  if (accounts.length === 0) return;

  const ids = planDisallowableBackfill(
    accounts.map((a) => ({
      id: field(a, 'id'),
      code: field(a, 'code'),
      accountType: field(a, 'account_type'),
      taxCategory: field(a, 'tax_category'),
      seededAt: field(a, 'seeded_at'),
      disallowable: Boolean(field(a, 'disallowable')),
    })),
    context?.businessType,
  );
  if (ids.length === 0) return;

  await knex('accounts').whereIn('id', ids).update({ disallowable: true });
};

exports.down = async () => {};
