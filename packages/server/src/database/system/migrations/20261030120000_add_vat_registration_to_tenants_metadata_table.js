/*
 * An organisation's VAT registration, beside its other tax identifiers: the
 * registration number, the accounting scheme (standard, flat rate or cash)
 * and which months its VAT quarters end in (or monthly).
 *
 * All nullable: most organisations are not registered for VAT, and every
 * existing organisation predates these.
 */
exports.up = function (knex) {
  return knex.schema.table('tenants_metadata', (table) => {
    table.string('vat_number', 20).nullable();
    table.string('vat_scheme', 20).nullable();
    table.string('vat_quarter_pattern', 20).nullable();
  });
};

exports.down = function (knex) {
  return knex.schema.table('tenants_metadata', (table) => {
    table.dropColumn('vat_number');
    table.dropColumn('vat_scheme');
    table.dropColumn('vat_quarter_pattern');
  });
};
