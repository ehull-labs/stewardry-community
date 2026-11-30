/*
 * Credit notes, vendor credits and sale receipts carry VAT the way invoices
 * and bills do. Their lines already have tax columns in `items_entries`; the
 * documents gain whether those lines include the tax, and the tax withheld.
 *
 * Applying a credit also gains a date of its own: on cash basis it is the day
 * the credit settled the invoice or bill. Existing applications take the day
 * they were recorded, the only date they have.
 *
 * Refunding or applying a vendor credit never updated the counters on the
 * vendor credit and bill. It does now, so they catch up with what was recorded;
 * otherwise a later delete would take away an amount never added.
 *
 * With the counters standing still, nothing stopped a bill being credited and
 * paid in full, or one credit being applied again and again. The counters take
 * what was recorded, over-use included: they are not clamped, and over-use is
 * warned about here. Run `tenants:credit-balances` first: it lists each document
 * with its old and new values, which this overwrites, and it keeps listing the
 * over-use afterwards.
 *
 * Existing documents have no tax: the columns default to zero and false, which
 * is what every one of them has meant until now.
 */
const DOCUMENTS = ['credit_notes', 'vendor_credits', 'sales_receipts'];
const APPLICATIONS = [
  'credit_note_applied_invoice',
  'vendor_credit_applied_bill',
];

/** Says so in the migration's output; `dueAmount` and friends stop at zero. */
const warnOfOverUse = async (knex) => {
  const [[{ credits, bills }]] = await knex.raw(`
    SELECT
      (SELECT COUNT(*) FROM VENDOR_CREDITS c WHERE
        COALESCE((SELECT SUM(r.amount) FROM REFUND_VENDOR_CREDIT_TRANSACTIONS r
          WHERE r.vendor_credit_id = c.id), 0) +
        COALESCE((SELECT SUM(a.amount) FROM VENDOR_CREDIT_APPLIED_BILL a
          WHERE a.vendor_credit_id = c.id), 0)
        > c.amount + IF(c.is_inclusive_tax, 0, c.tax_amount_withheld)
      ) AS credits,
      (SELECT COUNT(*) FROM BILLS b WHERE
        b.payment_amount +
        COALESCE((SELECT SUM(a.amount) FROM VENDOR_CREDIT_APPLIED_BILL a
          WHERE a.bill_id = b.id), 0)
        > b.amount
          - IF(b.discount_type = 'percentage', b.amount * COALESCE(b.discount, 0) / 100, COALESCE(b.discount, 0))
          + COALESCE(b.adjustment, 0)
          + IF(b.is_inclusive_tax, 0, COALESCE(b.tax_amount_withheld, 0))
      ) AS bills`);

  if (Number(credits) + Number(bills) > 0) {
    console.warn(
      `Over-used credits in ${knex.client.database()}: ${credits} vendor ` +
        `credit(s) and ${bills} bill(s). See tenants:credit-balances.`,
    );
  }
};

exports.up = async (knex) => {
  for (const name of DOCUMENTS) {
    await knex.schema.table(name, (table) => {
      table.boolean('is_inclusive_tax').defaultTo(false);
      table.decimal('tax_amount_withheld', 13, 2).defaultTo(0);
    });
  }
  for (const name of APPLICATIONS) {
    await knex.schema.table(name, (table) => {
      table.date('date').nullable();
    });
    await knex(name).update({ date: knex.raw('DATE(created_at)') });
  }
  await warnOfOverUse(knex);

  await knex('vendor_credits').update({
    refunded_amount: knex.raw(
      `COALESCE((SELECT SUM(r.amount) FROM REFUND_VENDOR_CREDIT_TRANSACTIONS r
        WHERE r.vendor_credit_id = VENDOR_CREDITS.id), 0)`,
    ),
    invoiced_amount: knex.raw(
      `COALESCE((SELECT SUM(a.amount) FROM VENDOR_CREDIT_APPLIED_BILL a
        WHERE a.vendor_credit_id = VENDOR_CREDITS.id), 0)`,
    ),
  });
  await knex('bills').update({
    credited_amount: knex.raw(
      `COALESCE((SELECT SUM(a.amount) FROM VENDOR_CREDIT_APPLIED_BILL a
        WHERE a.bill_id = BILLS.id), 0)`,
    ),
  });
};

exports.down = async (knex) => {
  for (const name of APPLICATIONS) {
    await knex.schema.table(name, (table) => {
      table.dropColumn('date');
    });
  }
  for (const name of DOCUMENTS) {
    await knex.schema.table(name, (table) => {
      table.dropColumn('is_inclusive_tax');
      table.dropColumn('tax_amount_withheld');
    });
  }
};
