/*
 * Repairs the owner accounts the original chart seed got wrong, on
 * organisations that already have them (see OwnerAccountsRepair for the
 * rules): drops the liability-typed "Owner A Drawings" when nothing uses it,
 * gives Loan its own `loan` slug, and moves Drawings off Owner's Equity's
 * code 30003 with a description that says what drawings are.
 *
 * Only rows the seed wrote are touched, and an account with any ledger line,
 * child account or reference elsewhere is never deleted. Running it twice
 * changes nothing. There is no down: the old values were wrong.
 */
import { planOwnerAccountsRepair } from '../../../modules/Accounts/repair/OwnerAccountsRepair';

/**
 * Whether anything in the tenant points at the account: a ledger line, a
 * child account, or any column that holds an account id, with or without a
 * foreign key (several cost and tax account columns have none).
 */
const isAccountInUse = async (knex, accountId: number): Promise<boolean> => {
  const [columns] = await knex.raw(
    `SELECT DISTINCT TABLE_NAME AS t, COLUMN_NAME AS c
       FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND LOWER(COLUMN_NAME) LIKE '%account_id'
     UNION
     SELECT DISTINCT TABLE_NAME AS t, COLUMN_NAME AS c
       FROM information_schema.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE()
        AND UPPER(REFERENCED_TABLE_NAME) = 'ACCOUNTS'
        AND UPPER(REFERENCED_COLUMN_NAME) = 'ID'`,
  );
  for (const ref of columns) {
    // Lower-cased so the tenant connection's snake-case mapper maps it back.
    const table = String(ref.t ?? ref.T).toLowerCase();
    const column = String(ref.c ?? ref.C).toLowerCase();
    const [rows] = await knex.raw(`SELECT 1 FROM ?? WHERE ?? = ? LIMIT 1`, [
      table,
      column,
      accountId,
    ]);
    if (rows.length > 0) return true;
  }
  return false;
};

exports.up = async (knex) => {
  const accounts = await knex('accounts').select(
    'id',
    'name',
    'slug',
    'code',
    'account_type',
    'description',
    'seeded_at',
  );
  const seededAccounts = accounts.map((a) => ({
    id: a.id,
    name: a.name,
    slug: a.slug,
    code: a.code,
    accountType: a.accountType ?? a.account_type,
    description: a.description,
    seededAt: a.seededAt ?? a.seeded_at,
  }));
  // Plan once to find the one account a delete would touch, then check only
  // that account for use before planning for real.
  const inUse = new Set<number>();
  for (const op of planOwnerAccountsRepair(seededAccounts, inUse)) {
    if (op.type === 'delete' && (await isAccountInUse(knex, op.id))) {
      inUse.add(op.id);
    }
  }
  const operations = planOwnerAccountsRepair(seededAccounts, inUse);
  for (const op of operations) {
    if (op.type === 'delete') {
      await knex('accounts').where('id', op.id).delete();
    } else {
      await knex('accounts').where('id', op.id).update(op.changes);
    }
  }
};

exports.down = async () => {};
