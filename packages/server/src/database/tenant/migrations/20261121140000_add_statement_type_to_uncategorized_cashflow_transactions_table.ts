/**
 * The transaction type a bank statement gives a line (DD, FPI, DEB, Card
 * payment…), kept as the bank wrote it (#8).
 */
exports.up = function (knex) {
  return knex.schema.table('uncategorized_cashflow_transactions', (table) => {
    table.string('statement_type', 100).nullable();
  });
};

exports.down = function (knex) {
  return knex.schema.table('uncategorized_cashflow_transactions', (table) => {
    table.dropColumn('statement_type');
  });
};
