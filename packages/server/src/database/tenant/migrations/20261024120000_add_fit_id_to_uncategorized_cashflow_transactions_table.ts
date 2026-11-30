exports.up = function (knex) {
  return knex.schema.table('uncategorized_cashflow_transactions', (table) => {
    table.string('fit_id').nullable();
    table.index(['account_id', 'fit_id']);
  });
};

exports.down = function (knex) {
  return knex.schema.table('uncategorized_cashflow_transactions', (table) => {
    table.dropIndex(['account_id', 'fit_id']);
    table.dropColumn('fit_id');
  });
};
