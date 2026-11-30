/**
 * Apps copied from a signed app list (MARKETPLACE_APP_LIST_URL).
 *
 * - `source`: `local` for a listing made on this instance, `app_list` once the
 *   signed list has taken it over. App-list rows are read-only here.
 * - `on_sale`: off sale stops new installations; existing ones keep working.
 * - `marketplace_app_list_state`: one row remembering the `issued_at` of the
 *   last list applied, so an older list replayed later is refused.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function (knex) {
  await knex.schema.table('marketplace_apps', (table) => {
    table.string('source').notNullable().defaultTo('local').index();
    table.boolean('on_sale').notNullable().defaultTo(true);
  });
  await knex.schema.createTable('marketplace_app_list_state', (table) => {
    table.increments('id');
    table.dateTime('last_issued_at').nullable();
    table.dateTime('last_applied_at').nullable();
    table.timestamps();
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('marketplace_app_list_state');
  await knex.schema.table('marketplace_apps', (table) => {
    table.dropColumn('on_sale');
    table.dropColumn('source');
  });
};
