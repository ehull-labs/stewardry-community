/*
 * The day of the month a financial year starts on (spec #46, ticket #52),
 * beside `fiscal_year`, which stays the lowercase name of the start month.
 * Every existing organisation keeps starting on the 1st of its month.
 */
exports.up = function (knex) {
  return knex.schema.table('tenants_metadata', (table) => {
    table.tinyint('fiscal_year_start_day').unsigned().notNullable().defaultTo(1);
  });
};

exports.down = function (knex) {
  return knex.schema.table('tenants_metadata', (table) => {
    table.dropColumn('fiscal_year_start_day');
  });
};
