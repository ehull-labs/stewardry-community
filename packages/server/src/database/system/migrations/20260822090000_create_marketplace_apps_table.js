/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function (knex) {
  return knex.schema.createTable('marketplace_apps', (table) => {
    table.increments('id');
    table.string('slug').notNullable().unique().index();
    table.string('name').notNullable();
    table.string('publisher_name').notNullable();
    table.string('publisher_email').nullable();
    table.text('short_description').nullable();
    table.text('description').nullable();
    table.string('icon_url', 2048).nullable();
    table.string('website_url', 2048).nullable();
    table.string('support_url', 2048).nullable();

    // The ceiling of scopes any installation of this app may hold.
    table.json('scopes_requested').notNullable();

    table.string('webhook_url', 2048).nullable();

    // The event keys the app declares it wants delivered to `webhook_url`.
    table.json('webhook_events').nullable();

    table.string('redirect_uri', 2048).nullable();

    // draft | in_review | published | suspended
    table.string('status').notNullable().defaultTo('draft').index();

    table
      .integer('created_by_user_id')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('users');

    table.dateTime('reviewed_at').nullable();
    table.dateTime('published_at').nullable();
    table.timestamps();
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function (knex) {
  return knex.schema.dropTableIfExists('marketplace_apps');
};
