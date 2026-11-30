/*
 * Gives accounts a tax category: the SA103F box a sole trader's or
 * partnership's income or costs report in (see SelfAssessment/TaxCategories).
 *
 * The column is nullable and every existing account is left NULL, meaning
 * not categorised, which is what every account meant before. Seeded
 * accounts get their default categories from a separate backfill.
 */
exports.up = async (knex) => {
  await knex.schema.table('accounts', (table) => {
    table.string('tax_category', 64).nullable().defaultTo(null);
  });
};

exports.down = async (knex) => {
  await knex.schema.table('accounts', (table) => {
    table.dropColumn('tax_category');
  });
};
