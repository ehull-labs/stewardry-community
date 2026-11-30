/*
 * One row per plan limit counter (`invoices_per_month`, ...), locked with
 * SELECT ... FOR UPDATE while a create counts against the limit, so two
 * creates at the same moment can't both see room for one more. Rows are added
 * the first time a counter is checked; the table holds nothing else.
 */
exports.up = (knex) => {
  return knex.schema.createTable('plan_limit_locks', (table) => {
    table.string('name', 64).primary();
  });
};

exports.down = (knex) => {
  return knex.schema.dropTableIfExists('plan_limit_locks');
};
