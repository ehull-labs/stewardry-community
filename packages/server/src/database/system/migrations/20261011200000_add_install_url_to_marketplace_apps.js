/**
 * Where the platform delivers an installation's API key.
 *
 * Installing an app mints a key scoped to that installation, but until now
 * the only place its plaintext appeared was the installer's screen, so an app
 * serving many organisations had no way to receive one key per organisation
 * and fell back to a single key configured by hand, which belongs to one
 * organisation. With an install URL the platform posts each new installation's
 * key straight to the app, signed, and tells it when an installation goes.
 *
 * Reviewed like the webhook URL: it receives credentials, so a published app
 * cannot repoint it without going back through review.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function (knex) {
  return knex.schema.table('marketplace_apps', (table) => {
    table.string('install_url', 2048).nullable();
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function (knex) {
  return knex.schema.table('marketplace_apps', (table) => {
    table.dropColumn('install_url');
  });
};
