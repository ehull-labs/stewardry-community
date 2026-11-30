/**
 * Turns `api_keys` into scoped, hashed credentials.
 *
 * The legacy `key` column is deliberately kept (and relaxed to nullable) so
 * already-issued plaintext keys keep authenticating; newly generated keys only
 * ever persist `key_hash` + the non-secret `key_prefix` lookup handle.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function (knex) {
  return knex.schema
    .table('api_keys', (table) => {
      table.string('key').nullable().alter();
    })
    .then(() =>
      knex.schema.table('api_keys', (table) => {
        table.json('scopes').nullable();
        table.string('key_hash', 128).nullable().index();
        table.string('key_prefix', 16).nullable().index();
        table
          .bigInteger('app_installation_id')
          .unsigned()
          .nullable()
          .index()
          .references('id')
          .inTable('app_installations')
          .onDelete('CASCADE');
        table.dateTime('last_used_at').nullable();
      }),
    )
    .then(() =>
      // Backfills the lookup handle of already-issued plaintext keys so the
      // api keys listing keeps rendering a token preview without ever
      // selecting the secret itself.
      knex.raw(`
        UPDATE API_KEYS
        SET    KEY_PREFIX = LEFT(\`KEY\`, 12)
        WHERE  \`KEY\` IS NOT NULL
      `),
    );
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function (knex) {
  return knex.schema
    .table('api_keys', (table) => {
      table.dropForeign(['app_installation_id']);
    })
    .then(() =>
      knex.schema.table('api_keys', (table) => {
        table.dropColumn('last_used_at');
        table.dropColumn('app_installation_id');
        table.dropColumn('key_prefix');
        table.dropColumn('key_hash');
        table.dropColumn('scopes');
      }),
    );
  // `key` intentionally stays nullable: hash-only keys issued after this
  // migration would violate a restored NOT NULL constraint.
};
