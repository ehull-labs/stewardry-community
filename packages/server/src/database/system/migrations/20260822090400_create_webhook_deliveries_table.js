/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function (knex) {
  return knex.schema.createTable('webhook_deliveries', (table) => {
    table.increments();
    table
      .integer('subscription_id')
      .unsigned()
      .notNullable()
      .index()
      .references('id')
      .inTable('webhook_subscriptions')
      .onDelete('CASCADE');
    table.bigInteger('tenant_id').unsigned().notNullable().index();
    table.string('event_name').notNullable().index();
    table.json('payload').notNullable();
    table.integer('response_status').nullable();
    table.text('response_body').nullable();
    table.integer('attempts').notNullable().defaultTo(0);
    table.dateTime('delivered_at').nullable().index();
    table.dateTime('failed_at').nullable().index();
    table.dateTime('next_retry_at').nullable().index();
    table.timestamps();
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function (knex) {
  return knex.schema.dropTableIfExists('webhook_deliveries');
};
