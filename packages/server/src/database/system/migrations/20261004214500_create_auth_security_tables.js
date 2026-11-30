/** @param {import('knex').Knex} knex */
exports.up = async function (knex) {
  await knex.schema.createTable('auth_passkeys', (table) => {
    table.increments('id');
    table
      .integer('user_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('CASCADE');
    table.string('credential_id', 1024).notNullable().unique();
    table.text('public_key').notNullable();
    table.bigInteger('counter').unsigned().notNullable().defaultTo(0);
    table.json('transports').nullable();
    table.string('name', 120).notNullable();
    table.dateTime('last_used_at').nullable();
    table.timestamps();
    table.index(['user_id', 'created_at']);
  });

  await knex.schema.createTable('auth_totp_credentials', (table) => {
    table.increments('id');
    table
      .integer('user_id')
      .unsigned()
      .notNullable()
      .unique()
      .references('id')
      .inTable('users')
      .onDelete('CASCADE');
    table.text('secret_ciphertext').notNullable();
    table.string('secret_iv', 64).notNullable();
    table.string('secret_tag', 64).notNullable();
    table.dateTime('enabled_at').nullable();
    table.timestamps();
  });

  await knex.schema.createTable('auth_recovery_codes', (table) => {
    table.increments('id');
    table
      .integer('user_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('users')
      .onDelete('CASCADE');
    table.string('code_hash', 128).notNullable().unique();
    table.dateTime('used_at').nullable();
    table.timestamps();
    table.index(['user_id', 'used_at']);
  });

  await knex.schema.createTable('auth_security_challenges', (table) => {
    table.string('id', 80).primary();
    table
      .integer('user_id')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('users')
      .onDelete('CASCADE');
    table.string('type', 64).notNullable();
    table.string('challenge_hash', 128).nullable();
    table.text('payload_ciphertext').nullable();
    table.string('payload_iv', 64).nullable();
    table.string('payload_tag', 64).nullable();
    table.dateTime('expires_at').notNullable();
    table.dateTime('consumed_at').nullable();
    table.timestamps();
    table.index(['user_id', 'type', 'expires_at']);
  });

  await knex.schema.createTable('auth_security_events', (table) => {
    table.increments('id');
    table
      .integer('user_id')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('users')
      .onDelete('SET NULL');
    table.string('action', 96).notNullable();
    table.string('credential_reference', 128).nullable();
    table.string('ip_address', 64).nullable();
    table.string('user_agent', 512).nullable();
    table.json('metadata').nullable();
    table.timestamps();
    table.index(['user_id', 'created_at']);
  });
};

/** @param {import('knex').Knex} knex */
exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('auth_security_events');
  await knex.schema.dropTableIfExists('auth_security_challenges');
  await knex.schema.dropTableIfExists('auth_recovery_codes');
  await knex.schema.dropTableIfExists('auth_totp_credentials');
  await knex.schema.dropTableIfExists('auth_passkeys');
};
