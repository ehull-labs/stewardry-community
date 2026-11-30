/**
 * Whether an organisation needs a billing-service yes to use an app. It only
 * decides the case where the billing service has never answered for that
 * organisation: flagged apps are then refused, the rest allowed. With no
 * billing service configured it does nothing.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function (knex) {
  return knex.schema.table('marketplace_apps', (table) => {
    table.boolean('requires_entitlement').notNullable().defaultTo(false);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function (knex) {
  return knex.schema.table('marketplace_apps', (table) => {
    table.dropColumn('requires_entitlement');
  });
};
