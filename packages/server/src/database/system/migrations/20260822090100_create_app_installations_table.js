/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function (knex) {
  return knex.schema.createTable('app_installations', (table) => {
    // BIGINT UNSIGNED, to match the `bigInteger(...).unsigned()` foreign keys
    // declared on `api_keys` and `webhook_subscriptions`.
    table.bigIncrements('id');

    table
      .integer('app_id')
      .unsigned()
      .notNullable()
      .index()
      .references('id')
      .inTable('marketplace_apps')
      .onDelete('CASCADE');

    table
      .bigInteger('tenant_id')
      .unsigned()
      .notNullable()
      .index()
      .references('id')
      .inTable('tenants')
      .onDelete('CASCADE');

    table
      .integer('installed_by_user_id')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('users');

    // The narrowed scopes granted at consent time.
    table.json('scopes_granted').notNullable();

    // active | uninstalled | suspended
    table.string('status').notNullable().defaultTo('active').index();

    table.dateTime('installed_at').notNullable();
    table.dateTime('uninstalled_at').nullable();
    table.timestamps();

    // An app may only be installed once per tenant.
    table.unique(['app_id', 'tenant_id']);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function (knex) {
  return knex.schema.dropTableIfExists('app_installations');
};
