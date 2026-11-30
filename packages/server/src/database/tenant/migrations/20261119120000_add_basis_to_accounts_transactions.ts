/*
 * Gives every ledger row an accounting basis, so the reports can be read on
 * cash basis as well as accrual.
 *
 * `basis` is 'accrual', 'cash', or NULL for a row that belongs to both, such
 * as a bank movement, a cash sale or a manual journal. Accrual reports read
 * accrual and NULL rows, which is every row there is today, so they do not
 * change. Cash reports read cash and NULL rows.
 *
 * Existing rows are classified:
 * - Invoices, bills, credit notes, vendor credits, bad-debt write-offs and
 *   opening debtor and creditor balances count income and costs before money
 *   moves: accrual. Cost of sales rows (costable) stay on both bases.
 * - On payments, bill payments and refunds the debtor or creditor rows and
 *   the exchange gain or loss rows are accrual. The bank row stays on both.
 *
 * Then every historical payment, bill payment and refund gets its cash-basis
 * rows: the paid document's stored rows less its debtor or creditor row,
 * scaled by the share paid and dated on the payment (see CashBasisBackfill).
 * New payments write the same rows themselves. This is a migration rather
 * than a command because it must happen for every organisation on deploy:
 * until it does, the cash reports would leave out everything paid before.
 *
 * Cash rows never move the stored account or contact balances, which stay
 * accrual, so nothing else changes.
 */
import { buildCashBasisBackfillRows } from '../../../modules/Ledger/CashBasisBackfill';

const TABLE = 'accounts_transactions';

const ACCRUAL_DOCUMENTS = [
  'SaleInvoice',
  'Bill',
  'CreditNote',
  'VendorCredit',
  'InvoiceWriteOff',
  'CustomerOpeningBalance',
  'VendorOpeningBalance',
];

/**
 * A settlement, the documents it settles and how to read them. Keys are
 * camelCase: the tenant knex maps column names both ways.
 */
const SETTLEMENTS = [
  {
    referenceType: 'PaymentReceive',
    documentType: 'SaleInvoice',
    documentTable: 'sales_invoices',
    table: 'payment_receives',
    entries: 'payment_receives_entries',
    settlementKey: 'paymentReceiveId',
    documentKey: 'invoiceId',
    paidColumn: 'paymentAmount',
    // Money in: what is not applied to an invoice stays with the customer.
    unappliedSign: 1,
  },
  {
    referenceType: 'BillPayment',
    documentType: 'Bill',
    documentTable: 'bills',
    table: 'bills_payments',
    entries: 'bills_payments_entries',
    settlementKey: 'billPaymentId',
    documentKey: 'billId',
    paidColumn: 'paymentAmount',
    unappliedSign: -1,
  },
  {
    referenceType: 'RefundCreditNote',
    documentType: 'CreditNote',
    documentTable: 'credit_notes',
    table: 'refund_credit_note_transactions',
    documentKey: 'creditNoteId',
    paidColumn: 'amount',
  },
  {
    referenceType: 'RefundVendorCredit',
    documentType: 'VendorCredit',
    documentTable: 'vendor_credits',
    table: 'refund_vendor_credit_transactions',
    documentKey: 'vendorCreditId',
    paidColumn: 'amount',
  },
];

const CHUNK = 200;

const chunk = (list: any[], size: number): any[][] => {
  const chunks = [];
  for (let i = 0; i < list.length; i += size) {
    chunks.push(list.slice(i, i + size));
  }
  return chunks;
};

const groupBy = (list: any[], key: (item: any) => number) => {
  const groups = new Map<number, any[]>();
  for (const item of list) {
    const id = key(item);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(item);
  }
  return groups;
};

/**
 * The debtor and creditor accounts, and the exchange gain or loss account.
 */
const readAccounts = async (knex) => {
  const control = await knex('accounts')
    .whereIn('account_type', ['accounts-receivable', 'accounts-payable'])
    .select('id');
  const exchange = await knex('accounts')
    .where('slug', 'exchange-grain-loss')
    .first('id');

  return {
    controlAccountIds: new Set<number>(control.map((row) => row.id)),
    exchangeAccountId: exchange?.id ?? null,
  };
};

const classifyExistingRows = async (knex, accounts) => {
  await knex(TABLE)
    .whereIn('reference_type', ACCRUAL_DOCUMENTS)
    .where((q) => q.whereNull('costable').orWhere('costable', false))
    .update({ basis: 'accrual' });

  const accrualAccountIds = [
    ...accounts.controlAccountIds,
    ...(accounts.exchangeAccountId ? [accounts.exchangeAccountId] : []),
  ];
  if (accrualAccountIds.length === 0) return;

  await knex(TABLE)
    .whereIn(
      'reference_type',
      SETTLEMENTS.map((s) => s.referenceType),
    )
    .whereIn('account_id', accrualAccountIds)
    .update({ basis: 'accrual' });
};

/**
 * Writes the cash rows of the settlements of one kind, a chunk at a time.
 */
const backfillSettlements = async (knex, settlement, accounts) => {
  const settlements = await knex(settlement.table).select('*');

  for (const batch of chunk(settlements, CHUNK)) {
    const ids = batch.map((row) => row.id);

    // What each settlement paid of which document.
    const allocations = settlement.entries
      ? await knex(settlement.entries).whereIn(settlement.settlementKey, ids)
      : batch.map((row) => ({ ...row, settlementId: row.id }));

    const allocationsBySettlement = groupBy(allocations, (row) =>
      settlement.entries ? row[settlement.settlementKey] : row.settlementId,
    );
    const documentIds = [
      ...new Set(allocations.map((row) => row[settlement.documentKey])),
    ].filter(Boolean);

    const documents = documentIds.length
      ? await knex(settlement.documentTable)
          .whereIn('id', documentIds)
          .select('id', 'exchangeRate')
      : [];
    const documentRates = new Map<number, number>(
      documents.map((row) => [row.id, Number(row.exchangeRate) || 1]),
    );
    const documentRows = groupBy(
      documentIds.length
        ? await knex(TABLE)
            .where('reference_type', settlement.documentType)
            .whereIn('reference_id', documentIds)
        : [],
      (row) => row.referenceId,
    );
    const settlementRows = groupBy(
      await knex(TABLE)
        .where('reference_type', settlement.referenceType)
        .whereIn('reference_id', ids),
      (row) => row.referenceId,
    );

    const inserts = batch.flatMap((row) => {
      const paid = allocationsBySettlement.get(row.id) || [];
      const applied = paid.reduce(
        (sum, entry) => sum + (Number(entry[settlement.paidColumn]) || 0),
        0,
      );
      const unapplied = settlement.unappliedSign
        ? settlement.unappliedSign *
          ((Number(row.amount) || 0) - applied) *
          (Number(row.exchangeRate) || 1)
        : 0;

      return buildCashBasisBackfillRows(
        {
          rows: settlementRows.get(row.id) || [],
          documents: paid.map((entry) => ({
            rows: documentRows.get(entry[settlement.documentKey]) || [],
            paidAmount: Number(entry[settlement.paidColumn]) || 0,
            exchangeRate: documentRates.get(entry[settlement.documentKey]) || 1,
          })),
          unappliedNetCredit:
            unapplied > 0.005 || unapplied < -0.005 ? unapplied : 0,
        },
        accounts,
      );
    });
    for (const rows of chunk(inserts, CHUNK)) {
      await knex(TABLE).insert(rows);
    }
  }
};

exports.up = async (knex) => {
  await knex.schema.table(TABLE, (table) => {
    table
      .enum('basis', ['cash', 'accrual'])
      .nullable()
      .defaultTo(null)
      .index()
      .after('note');
  });
  const accounts = await readAccounts(knex);

  await classifyExistingRows(knex, accounts);

  for (const settlement of SETTLEMENTS) {
    await backfillSettlements(knex, settlement, accounts);
  }
};

exports.down = async (knex) => {
  await knex(TABLE).where('basis', 'cash').delete();

  await knex.schema.table(TABLE, (table) => {
    table.dropColumn('basis');
  });
};
