/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function (knex) {
  return knex.schema
    .createTable('webhook_subscriptions', (table) => {
      table.increments();
      table
        .bigInteger('tenant_id')
        .unsigned()
        .notNullable()
        .index()
        .references('id')
        .inTable('tenants');
      table
        .bigInteger('app_installation_id')
        .unsigned()
        .nullable()
        .index()
        .references('id')
        .inTable('app_installations')
        .onDelete('CASCADE');
      table.string('event_name').notNullable().index();
      table.string('target_url', 2048).notNullable();
      table.string('signing_secret').notNullable();
      table.boolean('active').notNullable().defaultTo(true).index();
      table.integer('consecutive_failures').notNullable().defaultTo(0);
      table.dateTime('disabled_at').nullable();
      table.timestamps();
    })
    .then(() =>
      // A tenant may not register the same target url twice for the same event.
      // `target_url` on its own blows past the 3072 bytes InnoDB allows in a
      // single index, so only its prefix takes part in the unique key.
      //
      // The system connection runs with `knexSnakeCaseMappers({ upperCase: true })`,
      // so the schema builder above created up-cased identifiers. Raw statements
      // bypass that mapping and have to spell them out the same way, otherwise
      // this fails with ER_NO_SUCH_TABLE wherever table names are case sensitive.
      knex.raw(
        'ALTER TABLE `WEBHOOK_SUBSCRIPTIONS` ADD UNIQUE INDEX ' +
          '`WEBHOOK_SUBSCRIPTIONS_TENANT_EVENT_TARGET_UNIQUE` ' +
          '(`TENANT_ID`, `EVENT_NAME`, `TARGET_URL`(500))',
      ),
    );
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function (knex) {
  return knex.schema.dropTableIfExists('webhook_subscriptions');
};
