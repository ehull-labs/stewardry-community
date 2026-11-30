/*
 * Payment terms, in days after the invoice date (0 is on receipt).
 *
 * An invoice stores the terms it was made with; null is Custom, which is
 * what every existing invoice already meant: its due date was picked by hand.
 * A customer's terms override the organisation's default; null, as every
 * existing customer has, means they follow the organisation's.
 */
exports.up = async (knex) => {
  await knex.schema.table('sales_invoices', (table) => {
    table.integer('payment_terms_days').unsigned().nullable();
  });
  await knex.schema.table('contacts', (table) => {
    table.integer('payment_terms_days').unsigned().nullable();
  });
};

exports.down = async (knex) => {
  await knex.schema.table('contacts', (table) => {
    table.dropColumn('payment_terms_days');
  });
  await knex.schema.table('sales_invoices', (table) => {
    table.dropColumn('payment_terms_days');
  });
};
