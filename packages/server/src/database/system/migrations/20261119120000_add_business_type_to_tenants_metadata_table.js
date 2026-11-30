/*
 * Business type and trading name (spec #46, ticket #49). Both nullable: a
 * null business type means not chosen yet, which is only valid for an
 * organisation outside Great Britain or one that existed before business
 * types. Only a GB organisation has a business type, so only GB organisations
 * are backfilled: one with a company number is an LLP when the number has an
 * LLP prefix (OC England and Wales, SO Scotland, NC Northern Ireland) and a
 * limited company otherwise. Every other existing organisation stays without
 * a business type until it says (ADR 0005: answering never changes its books).
 */
const LLP_COMPANY_NUMBER_PREFIXES = ['OC', 'SO', 'NC'];

const withCompanyNumberInGb = (knex) =>
  knex('tenants_metadata')
    .whereNull('business_type')
    .where('location', 'GB')
    .whereNotNull('company_number')
    .whereNot('company_number', '');

const isLlpCompanyNumber = (query) =>
  query.whereRaw(
    `UPPER(SUBSTR(TRIM(company_number), 1, 2)) IN (${LLP_COMPANY_NUMBER_PREFIXES.map(() => '?').join(', ')})`,
    LLP_COMPANY_NUMBER_PREFIXES,
  );

const backfillBusinessType = async (knex) => {
  await isLlpCompanyNumber(withCompanyNumberInGb(knex)).update({
    business_type: 'llp',
  });
  await withCompanyNumberInGb(knex).update({
    business_type: 'limited_company',
  });
};

exports.up = async function (knex) {
  await knex.schema.table('tenants_metadata', (table) => {
    table.string('business_type', 20).nullable();
    table.string('trading_name', 255).nullable();
  });
  await backfillBusinessType(knex);
};

exports.down = function (knex) {
  return knex.schema.table('tenants_metadata', (table) => {
    table.dropColumn('business_type');
    table.dropColumn('trading_name');
  });
};

exports.backfillBusinessType = backfillBusinessType;
