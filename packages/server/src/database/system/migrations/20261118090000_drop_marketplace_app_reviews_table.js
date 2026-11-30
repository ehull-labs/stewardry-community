/**
 * Drops the marketplace review trail. Reviewing apps moved to the catalogue
 * provider (which seeded its records from this table), so
 * the core no longer writes or reads it.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function (knex) {
  return knex.schema.dropTableIfExists('marketplace_app_reviews');
};

/**
 * Recreates the table empty, as it was first made. The rows aren't restored.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function (knex) {
  return knex.schema.createTable('marketplace_app_reviews', (table) => {
    table.increments('id');

    table
      .integer('app_id')
      .unsigned()
      .notNullable()
      .index()
      .references('id')
      .inTable('marketplace_apps')
      .onDelete('CASCADE');

    table.string('action').notNullable().index();
    table.string('from_status').notNullable();
    table.string('to_status').notNullable();

    table
      .integer('actor_user_id')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('users');

    table.string('actor_email').nullable();

    table.text('reason').nullable();

    table.json('problem_scopes').nullable();

    table.json('attested_scopes').nullable();

    table.json('scopes_snapshot').notNullable();

    table.dateTime('created_at').notNullable().defaultTo(knex.fn.now()).index();
  });
};
