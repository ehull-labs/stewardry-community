/*
 * VAT registered (spec #46, ticket #51): whether the business is registered
 * for VAT, as its own yes or no, so a business can be registered before HMRC
 * has issued its VAT number. An existing organisation that has any of its VAT
 * registration (a VAT number, a VAT scheme or VAT quarters) starts as VAT
 * registered; every other existing organisation does not. Only the system
 * database is read: nothing in an organisation's own books decides it.
 */
const VAT_REGISTRATION_COLUMNS = [
  'vat_number',
  'vat_scheme',
  'vat_quarter_pattern',
];

const backfillVatRegistered = (knex) =>
  knex('tenants_metadata')
    .where((query) => {
      VAT_REGISTRATION_COLUMNS.forEach((column) => {
        query.orWhere((has) => has.whereNotNull(column).whereNot(column, ''));
      });
    })
    .update({ vat_registered: true });

exports.up = async function (knex) {
  await knex.schema.table('tenants_metadata', (table) => {
    table.boolean('vat_registered').notNullable().defaultTo(false);
  });
  await backfillVatRegistered(knex);
};

exports.down = function (knex) {
  return knex.schema.table('tenants_metadata', (table) => {
    table.dropColumn('vat_registered');
  });
};

exports.backfillVatRegistered = backfillVatRegistered;
