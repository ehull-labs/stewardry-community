/*
 * Gives accounts the two fields that split their costs in the
 * self-employment summary: `disallowable` and `business_use_percent` (see
 * SelfAssessment/BusinessUseSplit).
 *
 * Every existing account defaults to not disallowable at 100% business use,
 * which reports its whole amount as allowable: what every account meant
 * before. Nothing else reads these columns, so no figure outside the
 * summary changes.
 */
exports.up = async (knex) => {
  await knex.schema.table('accounts', (table) => {
    table.boolean('disallowable').notNullable().defaultTo(false);
    table.integer('business_use_percent').notNullable().defaultTo(100);
  });
};

exports.down = async (knex) => {
  await knex.schema.table('accounts', (table) => {
    table.dropColumn('disallowable');
    table.dropColumn('business_use_percent');
  });
};
