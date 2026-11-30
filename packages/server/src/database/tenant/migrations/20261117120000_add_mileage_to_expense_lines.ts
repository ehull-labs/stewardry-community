/*
 * A simplified-expense line (HMRC flat-rate mileage for now) records the
 * units it was worked out from, so the miles claimed in a tax year can be
 * totted up and the 10,000-mile car threshold applied: what kind of allowance
 * it is, how many units, and the rate each unit was paid at.
 *
 * Ordinary expense lines leave all three null.
 */
exports.up = (knex) => {
  return knex.schema.table('expense_transaction_categories', (table) => {
    table.string('allowance_type', 32).nullable().index();
    table.decimal('quantity', 13, 3).nullable();
    table.decimal('unit_rate', 13, 4).nullable();
  });
};

exports.down = (knex) => {
  return knex.schema.table('expense_transaction_categories', (table) => {
    table.dropIndex(['allowance_type']);
    table.dropColumn('allowance_type');
    table.dropColumn('quantity');
    table.dropColumn('unit_rate');
  });
};
