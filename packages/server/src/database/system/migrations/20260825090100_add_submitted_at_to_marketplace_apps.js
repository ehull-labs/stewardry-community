/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function (knex) {
  return knex.schema.alterTable('marketplace_apps', (table) => {
    // Queue age has no honest source without it: `created_at` is when the
    // draft was started and `updated_at` moves on any edit.
    table.dateTime('submitted_at').nullable();
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function (knex) {
  return knex.schema.alterTable('marketplace_apps', (table) => {
    table.dropColumn('submitted_at');
  });
};
