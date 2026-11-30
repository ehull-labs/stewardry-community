/*
 * The type of the last accounts the register holds for a company.
 *
 * Null until the register is next asked, because the stored raw profile
 * doesn't carry the type. A company that has filed nothing is stored as
 * `none`, so null always means not known yet.
 */
exports.up = function (knex) {
  return knex.schema.alterTable('organization_company_profiles', (table) => {
    table.string('last_accounts_type', 60).nullable();
  });
};

exports.down = function (knex) {
  return knex.schema.alterTable('organization_company_profiles', (table) => {
    table.dropColumn('last_accounts_type');
  });
};
