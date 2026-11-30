/**
 * A one-line price an app list may publish for an app ("£4 a month, …"),
 * shown on the install consent page. Optional: the core has no prices of its
 * own, so without one the page says only that a paid app is billed.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function (knex) {
  return knex.schema.table('marketplace_apps', (table) => {
    table.string('price_summary', 500).nullable();
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function (knex) {
  return knex.schema.table('marketplace_apps', (table) => {
    table.dropColumn('price_summary');
  });
};
