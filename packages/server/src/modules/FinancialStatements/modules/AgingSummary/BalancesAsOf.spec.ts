import { ARAgingSummaryRepository } from '../ARAgingSummary/ARAgingSummaryRepository';
import { APAgingSummaryRepository } from '../APAgingSummary/APAgingSummaryRepository';
import { SaleInvoice } from '@/modules/SaleInvoices/models/SaleInvoice';
import { Bill } from '@/modules/Bills/models/Bill';

/**
 * A query builder stand-in: every call chains, and awaiting it gives `rows`.
 */
const queryResolving = (rows: unknown[]) => {
  const builder = new Proxy(
    {},
    {
      get: (_target, prop) =>
        prop === 'then'
          ? (resolve: (value: unknown) => unknown) => resolve(rows)
          : () => builder,
    },
  );
  return builder;
};

const modelResolving = (rows: unknown[]) => () => ({
  query: () => queryResolving(rows),
});

const invoice = (data: Record<string, unknown>) =>
  SaleInvoice.fromJson({
    customerId: 1,
    balance: 100,
    paymentAmount: 0,
    creditedAmount: 0,
    writtenoffAmount: 0,
    discount: 0,
    exchangeRate: 1,
    ...data,
  });

const bill = (data: Record<string, unknown>) =>
  Bill.fromJson({
    vendorId: 1,
    amount: 100,
    paymentAmount: 0,
    creditedAmount: 0,
    discount: 0,
    exchangeRate: 1,
    ...data,
  });

const AS_DATE = '2026-03-31';

const loadAR = async ({
  invoices,
  payments = [],
  credits = [],
}: {
  invoices: SaleInvoice[];
  payments?: Array<{ id: number; amount: number }>;
  credits?: Array<{ id: number; amount: number }>;
}) => {
  const repository = new ARAgingSummaryRepository();
  Object.assign(repository, {
    tenancyContext: {
      getTenantMetadata: async () => ({ baseCurrency: 'GBP' }),
    },
    customerModel: modelResolving([{ id: 1 }]),
    // Overdue and current invoices come from separate queries; the report
    // date splits them by due date, so here every invoice is overdue.
    saleInvoiceModel: (() => {
      let call = 0;
      return () => ({
        query: () => queryResolving(call++ === 0 ? invoices : []),
      });
    })(),
    paymentReceivedEntryModel: modelResolving(payments),
    creditNoteAppliedInvoiceModel: modelResolving(credits),
  });
  repository.setFilter({
    asDate: AS_DATE,
    customersIds: [],
    branchesIds: [],
  } as any);
  await repository.load();

  return Object.fromEntries(
    repository.overdueSaleInvoices.map((i) => [i.id, i.dueAmount]),
  );
};

const loadAP = async ({
  bills,
  payments = [],
  credits = [],
}: {
  bills: Bill[];
  payments?: Array<{ id: number; amount: number }>;
  credits?: Array<{ id: number; amount: number }>;
}) => {
  const repository = new APAgingSummaryRepository();
  Object.assign(repository, {
    tenancyContext: {
      getTenantMetadata: async () => ({ baseCurrency: 'GBP' }),
    },
    vendorModel: modelResolving([{ id: 1 }]),
    // Due bills are loaded first, then overdue bills.
    billModel: (() => {
      let call = 0;
      return () => ({
        query: () => queryResolving(call++ === 1 ? bills : []),
      });
    })(),
    billPaymentEntryModel: modelResolving(payments),
    vendorCreditAppliedBillModel: modelResolving(credits),
  });
  repository.setFilter({
    asDate: AS_DATE,
    vendorsIds: [],
    branchesIds: [],
  } as any);
  await repository.load();

  return Object.fromEntries(
    repository.overdueBills.map((b) => [b.id, b.dueAmount]),
  );
};

describe('Aging summary balances as of the report date', () => {
  describe('aged debtors', () => {
    it('shows the full balance of an invoice paid after the report date', async () => {
      // Paid in full on 10 April: the stored counter says 100, but no payment
      // was dated on or before 31 March.
      const due = await loadAR({
        invoices: [invoice({ id: 1, paymentAmount: 100 })],
      });

      expect(due).toEqual({ 1: 100 });
    });

    it('counts only the part payment made before the report date', async () => {
      const due = await loadAR({
        invoices: [invoice({ id: 1, paymentAmount: 100 })],
        payments: [{ id: 1, amount: 40 }],
      });

      expect(due).toEqual({ 1: 60 });
    });

    it('applies credit notes by the date they were applied', async () => {
      const due = await loadAR({
        invoices: [
          invoice({ id: 1, creditedAmount: 100 }),
          invoice({ id: 2, creditedAmount: 100 }),
        ],
        // Only invoice 2's credit was applied by 31 March.
        credits: [{ id: 2, amount: 100 }],
      });

      expect(due).toEqual({ 1: 100 });
    });

    it('applies write-offs by the date they were written off', async () => {
      const due = await loadAR({
        invoices: [
          invoice({
            id: 1,
            writtenoffAmount: 100,
            writtenoffAt: '2026-04-05',
          }),
          invoice({
            id: 2,
            writtenoffAmount: 100,
            writtenoffAt: '2026-03-01',
          }),
        ],
      });

      expect(due).toEqual({ 1: 100 });
    });

    it('matches the stored balances when everything was settled by the report date', async () => {
      const invoices = [
        invoice({ id: 1, paymentAmount: 30, creditedAmount: 20 }),
        invoice({ id: 2, paymentAmount: 100 }),
      ];
      const stored = Object.fromEntries(
        invoices.filter((i) => i.dueAmount > 0).map((i) => [i.id, i.dueAmount]),
      );
      const due = await loadAR({
        invoices,
        payments: [
          { id: 1, amount: 30 },
          { id: 2, amount: 100 },
        ],
        credits: [{ id: 1, amount: 20 }],
      });

      expect(due).toEqual(stored);
      expect(due).toEqual({ 1: 50 });
    });
  });

  describe('aged creditors', () => {
    it('shows the full balance of a bill paid after the report date', async () => {
      const due = await loadAP({
        bills: [bill({ id: 1, paymentAmount: 100 })],
      });

      expect(due).toEqual({ 1: 100 });
    });

    it('counts payments and supplier credits dated on or before the report date', async () => {
      const due = await loadAP({
        bills: [
          bill({ id: 1, paymentAmount: 100 }),
          bill({ id: 2, paymentAmount: 50, creditedAmount: 50 }),
        ],
        payments: [
          { id: 1, amount: 25 },
          { id: 2, amount: 50 },
        ],
        credits: [{ id: 2, amount: 50 }],
      });

      expect(due).toEqual({ 1: 75 });
    });
  });
});
