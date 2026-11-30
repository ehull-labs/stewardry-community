/*
 * The default income account (#117): the account a free-text line on an
 * invoice, quote, receipt or credit note is booked to unless the line names
 * one of its own. Existing organisations get Sales (the seeded "Sales of
 * Product Income" account), the account new ones are seeded with.
 *
 * A new organisation's migrations run before its chart is seeded, so there is
 * no Sales account yet and this does nothing: the settings seed writes it
 * instead. An organisation that already has the setting, or has deleted the
 * Sales account, is left alone. Running it twice changes nothing.
 */
const GROUP = 'sales';
const KEY = 'default_income_account';
const SALES_SLUG = 'sales-of-product-income';

/** A column of a raw row, whichever way the connection's mapper cased it. */
const field = (row, snake: string) =>
  row?.[snake] ??
  row?.[snake.toUpperCase()] ??
  row?.[snake.replace(/_([a-z])/g, (_m, c) => c.toUpperCase())];

exports.up = async (knex) => {
  const sales = await knex('accounts').where('slug', SALES_SLUG).first('id');
  if (!sales) return;

  const existing = await knex('settings')
    .where({ group: GROUP, key: KEY })
    .first('id');
  if (existing) return;

  await knex('settings').insert({
    group: GROUP,
    key: KEY,
    value: String(field(sales, 'id')),
  });
};

exports.down = async (knex) => {
  await knex('settings').where({ group: GROUP, key: KEY }).delete();
};
