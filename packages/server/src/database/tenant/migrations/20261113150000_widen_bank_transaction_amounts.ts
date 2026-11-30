/*
 * Imported bank lines and their matches were created with a bare
 * `decimal('amount')`, which knex makes DECIMAL(8,2): no line could be more
 * than 999,999.99, so a property sale, loan drawdown or large transfer could
 * not be imported. They now hold what the ledger holds, DECIMAL(13,3).
 *
 * Bank rule conditions keep their value as a string, and recognised
 * transactions have no amount, so nothing else in banking needs widening.
 *
 * Going back narrows the columns again, which fails on a database already
 * holding a line too large for them.
 */
const TABLES = [
  'uncategorized_cashflow_transactions',
  'matched_bank_transactions',
];

exports.up = async (knex) => {
  for (const table of TABLES) {
    await knex.schema.alterTable(table, (t) => {
      t.decimal('amount', 13, 3).alter();
    });
  }
};

exports.down = async (knex) => {
  for (const table of TABLES) {
    await knex.schema.alterTable(table, (t) => {
      t.decimal('amount').alter();
    });
  }
};
