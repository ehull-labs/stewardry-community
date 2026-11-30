/*
 * Marks the organisation's Cash sale customer: the one its receipts belong to
 * when the sale was to no one in particular.
 *
 * True on that one customer and null on every other contact, so the unique
 * index allows only one: two receipts saved at once without a customer can't
 * both make one.
 */
exports.up = async (knex) => {
  await knex.schema.table('contacts', (table) => {
    table.boolean('is_cash_sale').nullable();
    table.unique(['is_cash_sale']);
  });
};

exports.down = async (knex) => {
  await knex.schema.table('contacts', (table) => {
    table.dropUnique(['is_cash_sale']);
    table.dropColumn('is_cash_sale');
  });
};
