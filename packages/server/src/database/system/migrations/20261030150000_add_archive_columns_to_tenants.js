/*
 * An organisation can be archived: its database dumped to storage and
 * dropped, to be restored when someone next signs in.
 *
 * - `archived_at`: set once the dump is stored and verified, cleared by a
 *   restore. While it is set the dump, not the database, is the organisation.
 * - `archiving_at`: set for as long as an archive is running.
 * - `archive_key`, `archive_checksum`: where the dump is and its SHA-256.
 */
exports.up = function (knex) {
  return knex.schema.table('tenants', (table) => {
    table.dateTime('archived_at').nullable();
    table.dateTime('archiving_at').nullable();
    table.string('archive_key').nullable();
    table.string('archive_checksum', 64).nullable();
  });
};

exports.down = function (knex) {
  return knex.schema.table('tenants', (table) => {
    table.dropColumn('archived_at');
    table.dropColumn('archiving_at');
    table.dropColumn('archive_key');
    table.dropColumn('archive_checksum');
  });
};
