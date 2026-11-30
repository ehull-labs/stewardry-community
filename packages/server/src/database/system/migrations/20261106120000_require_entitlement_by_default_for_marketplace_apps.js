/**
 * Listings now need a billing-service yes unless a marketplace admin marks
 * them otherwise. The core holds no prices, so it can't tell a paid listing
 * from a free one: every listing starts out needing a yes, which only matters
 * while the billing service has no recent answer, and an admin clears the flag
 * on the free ones (`POST /marketplace/apps/:id/requires-entitlement`).
 *
 * Existing listings are flagged too. Without a billing service configured the
 * flag does nothing.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function (knex) {
  await knex.schema.alterTable('marketplace_apps', (table) => {
    table.boolean('requires_entitlement').notNullable().defaultTo(true).alter();
  });
  await knex('marketplace_apps').update({ requires_entitlement: true });
};

/**
 * Puts the old default back. The flags set on the way up stay set: nothing
 * records which listings were off before.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function (knex) {
  return knex.schema.alterTable('marketplace_apps', (table) => {
    table.boolean('requires_entitlement').notNullable().defaultTo(false).alter();
  });
};
