/*
 * UK organisations are identified by two numbers that belong on the company
 * profile: the Companies House registration number, which must appear on
 * business correspondence, and the Unique Taxpayer Reference.
 *
 * They sit beside tax_number rather than in their own table because they are
 * organisation metadata of exactly the same kind: one value per organisation,
 * read whenever the organisation is read.
 *
 * Both are nullable — every existing organisation predates them, and an
 * organisation outside the UK has neither.
 */
exports.up = function (knex) {
  return knex.schema.table('tenants_metadata', (table) => {
    // Companies House numbers are 8 characters and can carry a leading zero
    // or a two-letter prefix (SC, NI), so this is a string, never a number.
    table.string('company_number', 20).nullable();

    // A UTR is 10 digits, again stored as text: leading zeros are significant
    // and it is an identifier, not a quantity.
    table.string('utr', 20).nullable();
  });
};

exports.down = function (knex) {
  return knex.schema.table('tenants_metadata', (table) => {
    table.dropColumn('company_number');
    table.dropColumn('utr');
  });
};
