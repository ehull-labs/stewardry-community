/*
 * Expenses carry VAT the way bills do: each category line may name a tax
 * rate, keeps the rate it was charged at and the tax worked out from it, and
 * the expense says whether its line amounts include that tax.
 *
 * Existing expenses have no tax: the columns are nullable or default to zero
 * and false, which is what every expense has meant until now.
 */
exports.up = (knex) => {
  return knex.schema
    .table('expense_transaction_categories', (table) => {
      table
        .integer('tax_rate_id')
        .unsigned()
        .nullable()
        .references('id')
        .inTable('tax_rates');
      table.decimal('tax_rate').unsigned().nullable();
      table.decimal('tax_amount', 13, 3).defaultTo(0);
    })
    .table('expenses_transactions', (table) => {
      table.boolean('is_inclusive_tax').defaultTo(false);
    });
};

exports.down = (knex) => {
  return knex.schema
    .table('expense_transaction_categories', (table) => {
      table.dropForeign(['tax_rate_id']);
      table.dropColumn('tax_rate_id');
      table.dropColumn('tax_rate');
      table.dropColumn('tax_amount');
    })
    .table('expenses_transactions', (table) => {
      table.dropColumn('is_inclusive_tax');
    });
};
