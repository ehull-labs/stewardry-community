/**
 * Gives an app somewhere to send you once it is installed.
 *
 * Installing an app used to lead to a Manage button that returned to the list
 * of installed apps: a loop rather than a destination. Anything an app can
 * actually do lives in the app, so the platform needs to know where that is,
 * and needs to know it generically — as a property of any app, not as a branch
 * on a particular one's name.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function (knex) {
  await knex.schema.alterTable('marketplace_apps', (table) => {
    // Where the app's own interface lives. Apps are separate products, often
    // separately licensed, and they host their own screens.
    table.string('launch_url', 2048).nullable();
  });

  /*
   * An earlier migration seeded one specific app's listing, and that listing
   * described how the app worked rather than what it did. Publisher-supplied
   * copy belongs to the publisher and reaches the catalogue through the API,
   * not through the platform's own schema history — a platform that ships a
   * particular app's copy is no longer a platform. The seed has been removed.
   *
   * A fresh database is unaffected. A database that already applied the seed
   * needs one statement before migrations will run at all, because knex checks
   * that every applied migration still exists before it runs anything, and so
   * a migration cannot clean up after a deleted migration:
   *
   *   SELECT name FROM knex_migrations
   *    WHERE name LIKE '%_seed_%_marketplace_app.js';
   *   -- then delete the row it returns
   *
   * The name is looked up rather than written here so this file does not carry
   * the removed listing's name around with it.
   *
   * The app row and any installations are deliberately left alone. An
   * operator's data is theirs, and deleting it to tidy our history would be
   * the wrong trade.
   */
};

exports.down = function (knex) {
  return knex.schema.alterTable('marketplace_apps', (table) => {
    table.dropColumn('launch_url');
  });
};
