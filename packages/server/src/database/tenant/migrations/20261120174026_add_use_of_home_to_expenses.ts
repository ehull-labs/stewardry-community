/*
 * A use of home claim (HMRC's flat monthly amount for working from home)
 * records the month it claims for and the hours worked at home that month.
 * At most one claim per month: the unique index backs up the check the use
 * of home service makes before saving.
 *
 * Every other expense leaves both null.
 */
exports.up = (knex) => {
  return knex.schema.table('expenses_transactions', (table) => {
    table.string('use_of_home_month', 7).nullable().unique();
    table.integer('use_of_home_hours').unsigned().nullable();
  });
};

exports.down = (knex) => {
  return knex.schema.table('expenses_transactions', (table) => {
    table.dropUnique(['use_of_home_month']);
    table.dropColumn('use_of_home_month');
    table.dropColumn('use_of_home_hours');
  });
};
