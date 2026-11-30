/**
 * Whether a launch into an app says if the person opening it may manage the
 * organisation's apps (Preferences:Mutate, what removing an installation
 * needs), and signs over it. Off by default: the signature changes with it, so
 * an app verifying the older format would refuse the link.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function (knex) {
  return knex.schema.table('marketplace_apps', (table) => {
    table.boolean('launch_includes_manage').notNullable().defaultTo(false);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function (knex) {
  return knex.schema.table('marketplace_apps', (table) => {
    table.dropColumn('launch_includes_manage');
  });
};
