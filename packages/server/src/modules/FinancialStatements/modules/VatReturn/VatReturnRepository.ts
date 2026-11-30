import { Inject, Injectable } from '@nestjs/common';
import * as moment from 'moment';
import { sumBy } from 'lodash';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { SaleInvoice } from '@/modules/SaleInvoices/models/SaleInvoice';
import { SaleReceipt } from '@/modules/SaleReceipts/models/SaleReceipt';
import { CreditNote } from '@/modules/CreditNotes/models/CreditNote';
import { RefundCreditNote } from '@/modules/CreditNoteRefunds/models/RefundCreditNote';
import { Bill } from '@/modules/Bills/models/Bill';
import { VendorCredit } from '@/modules/VendorCredit/models/VendorCredit';
import { CreditNoteAppliedInvoice } from '@/modules/CreditNotesApplyInvoice/models/CreditNoteAppliedInvoice';
import { VendorCreditAppliedBill } from '@/modules/VendorCreditsApplyBills/models/VendorCreditAppliedBill';
import { RefundVendorCredit } from '@/modules/VendorCreditsRefund/models/RefundVendorCredit';
import { Expense } from '@/modules/Expenses/models/Expense.model';
import { PaymentReceived } from '@/modules/PaymentReceived/models/PaymentReceived';
import { BillPayment } from '@/modules/BillPayments/models/BillPayment';
import { TaxRateModel } from '@/modules/TaxRates/models/TaxRate.model';
import { ItemEntry } from '@/modules/TransactionItemEntry/models/ItemEntry';
import {
  netInScopeOfVat,
  OUTSIDE_THE_SCOPE_OF_VAT_CODE,
  VatReturnDocument,
} from './VatReturnBoxes';

type Settlements = Record<number, VatReturnDocument['settlements']>;

/** Ids of the tax rates that mark a line as outside the scope of VAT. */
type OutsideTheScope = Set<number>;

const toDate = (value: Date | string) => moment(value).format('YYYY-MM-DD');

/**
 * Reads the sales and purchase documents behind a VAT return.
 *
 * The figures come from the documents rather than the ledger: invoices,
 * receipts and credit notes on the sales side; bills, vendor credits and
 * expenses on the purchase side. Only issued documents count: delivered
 * invoices, closed receipts, opened bills and credits, published expenses.
 *
 * A document is loaded when it is dated in the period or something settled it
 * in the period, which covers both bases; the calculation decides how much of
 * it belongs.
 *
 * A credit applied to an invoice or bill settles both documents for the amount
 * applied. No money moves, so on cash basis the two cancel out at the rates
 * they carry, and the VAT left is the VAT on what was actually paid.
 *
 * Lines charged at the rate coded `VAT-OUTSIDE-SCOPE` are outside the scope of
 * VAT and left out of a document's net. They stay in its total, so on cash
 * basis a payment still settles the same share of the document.
 */
@Injectable()
export class VatReturnRepository {
  constructor(
    @Inject(SaleInvoice.name)
    private readonly saleInvoiceModel: TenantModelProxy<typeof SaleInvoice>,
    @Inject(SaleReceipt.name)
    private readonly saleReceiptModel: TenantModelProxy<typeof SaleReceipt>,
    @Inject(CreditNote.name)
    private readonly creditNoteModel: TenantModelProxy<typeof CreditNote>,
    @Inject(RefundCreditNote.name)
    private readonly refundCreditNoteModel: TenantModelProxy<
      typeof RefundCreditNote
    >,
    @Inject(Bill.name)
    private readonly billModel: TenantModelProxy<typeof Bill>,
    @Inject(VendorCredit.name)
    private readonly vendorCreditModel: TenantModelProxy<typeof VendorCredit>,
    @Inject(RefundVendorCredit.name)
    private readonly refundVendorCreditModel: TenantModelProxy<
      typeof RefundVendorCredit
    >,
    @Inject(CreditNoteAppliedInvoice.name)
    private readonly creditNoteAppliedInvoiceModel: TenantModelProxy<
      typeof CreditNoteAppliedInvoice
    >,
    @Inject(VendorCreditAppliedBill.name)
    private readonly vendorCreditAppliedBillModel: TenantModelProxy<
      typeof VendorCreditAppliedBill
    >,
    @Inject(Expense.name)
    private readonly expenseModel: TenantModelProxy<typeof Expense>,
    @Inject(PaymentReceived.name)
    private readonly paymentReceivedModel: TenantModelProxy<
      typeof PaymentReceived
    >,
    @Inject(BillPayment.name)
    private readonly billPaymentModel: TenantModelProxy<typeof BillPayment>,
    @Inject(TaxRateModel.name)
    private readonly taxRateModel: TenantModelProxy<typeof TaxRateModel>,
  ) {}

  /**
   * @param {string} fromDate - YYYY-MM-DD
   * @param {string} toDate - YYYY-MM-DD
   * @returns {Promise<VatReturnDocument[]>}
   */
  public async documents(
    fromDate: string,
    toDate: string,
  ): Promise<VatReturnDocument[]> {
    const range: [string, string] = [fromDate, toDate];
    const outside = await this.outsideTheScopeRates();
    const groups = await Promise.all([
      this.invoices(range, outside),
      this.receipts(range, outside),
      this.creditNotes(range, outside),
      this.bills(range, outside),
      this.vendorCredits(range, outside),
      this.expenses(range, outside),
    ]);
    return groups.flat();
  }

  /**
   * The tax rates that mark a line as outside the scope of VAT.
   */
  private async outsideTheScopeRates(): Promise<OutsideTheScope> {
    const rates = await this.taxRateModel()
      .query()
      .where('code', OUTSIDE_THE_SCOPE_OF_VAT_CODE);

    return new Set(rates.map((rate) => rate.id));
  }

  /**
   * Credit notes applied to invoices in the period.
   */
  private creditNoteApplications(range: [string, string]) {
    return this.creditNoteAppliedInvoiceModel()
      .query()
      .whereBetween('date', range);
  }

  /**
   * Vendor credits applied to bills in the period.
   */
  private vendorCreditApplications(range: [string, string]) {
    return this.vendorCreditAppliedBillModel()
      .query()
      .whereBetween('date', range);
  }

  /**
   * Invoice payments received and credits applied in the period, by invoice.
   */
  private async invoiceSettlements(
    range: [string, string],
  ): Promise<Settlements> {
    const applications = await this.creditNoteApplications(range);
    const payments = await this.paymentReceivedModel()
      .query()
      .whereBetween('paymentDate', range)
      .withGraphFetched('entries');

    return groupSettlements([
      ...payments.flatMap((payment) =>
        (payment.entries || []).map((entry) => ({
          id: entry.invoiceId,
          date: toDate(payment.paymentDate),
          amount: entry.paymentAmount,
        })),
      ),
      ...applications.map((application) => ({
        id: application.invoiceId,
        date: toDate(application.date),
        amount: application.amount,
      })),
    ]);
  }

  /**
   * Bill payments made and credits applied in the period, by bill.
   */
  private async billSettlements(range: [string, string]): Promise<Settlements> {
    const applications = await this.vendorCreditApplications(range);
    const payments = await this.billPaymentModel()
      .query()
      .whereBetween('paymentDate', range)
      .withGraphFetched('entries');

    return groupSettlements([
      ...payments.flatMap((payment) =>
        (payment.entries || []).map((entry) => ({
          id: entry.billId,
          date: toDate(payment.paymentDate),
          amount: entry.paymentAmount,
        })),
      ),
      ...applications.map((application) => ({
        id: application.billId,
        date: toDate(application.date),
        amount: application.amount,
      })),
    ]);
  }

  private async invoices(range: [string, string], outside: OutsideTheScope) {
    const settlements = await this.invoiceSettlements(range);
    const invoices = await this.saleInvoiceModel()
      .query()
      .whereNotNull('deliveredAt')
      .where((q) =>
        q
          .whereBetween('invoiceDate', range)
          .orWhereIn('id', Object.keys(settlements).map(Number)),
      )
      .withGraphFetched('entries');

    return invoices.map(
      (invoice): VatReturnDocument => ({
        side: 'sales',
        date: toDate(invoice.invoiceDate),
        ...netAndVat(
          invoice.total,
          invoice.taxAmountWithheld,
          invoice.exchangeRate,
          invoice.entries,
          outside,
        ),
        total: invoice.total,
        settlements: settlements[invoice.id] || [],
      }),
    );
  }

  private async receipts(range: [string, string], outside: OutsideTheScope) {
    const receipts = await this.saleReceiptModel()
      .query()
      .whereNotNull('closedAt')
      .whereBetween('receiptDate', range)
      .withGraphFetched('entries');

    // Receipts are paid when they are issued.
    return receipts.map(
      (receipt): VatReturnDocument => ({
        side: 'sales',
        date: toDate(receipt.receiptDate),
        ...netAndVat(
          receipt.total,
          receipt.taxAmountWithheld,
          receipt.exchangeRate,
          receipt.entries,
          outside,
        ),
        total: receipt.total,
        settlements: [
          { date: toDate(receipt.receiptDate), amount: receipt.total },
        ],
      }),
    );
  }

  private async creditNotes(range: [string, string], outside: OutsideTheScope) {
    const refunds = await this.refundCreditNoteModel()
      .query()
      .whereBetween('date', range);
    const applications = await this.creditNoteApplications(range);
    const settlements = groupSettlements([
      ...refunds.map((refund) => ({
        id: refund.creditNoteId,
        date: toDate(refund.date),
        amount: refund.amount,
      })),
      ...applications.map((application) => ({
        id: application.creditNoteId,
        date: toDate(application.date),
        amount: application.amount,
      })),
    ]);
    const creditNotes = await this.creditNoteModel()
      .query()
      .whereNotNull('openedAt')
      .where((q) =>
        q
          .whereBetween('creditNoteDate', range)
          .orWhereIn('id', Object.keys(settlements).map(Number)),
      )
      .withGraphFetched('entries');

    // Credit notes reduce the value of sales and the VAT due on them.
    return creditNotes.map(
      (note): VatReturnDocument => ({
        side: 'sales',
        date: toDate(note.creditNoteDate),
        ...netAndVat(
          -note.total,
          -note.taxAmountWithheld,
          note.exchangeRate,
          note.entries,
          outside,
        ),
        total: note.total,
        settlements: settlements[note.id] || [],
      }),
    );
  }

  private async bills(range: [string, string], outside: OutsideTheScope) {
    const settlements = await this.billSettlements(range);
    const bills = await this.billModel()
      .query()
      .whereNotNull('openedAt')
      .where((q) =>
        q
          .whereBetween('billDate', range)
          .orWhereIn('id', Object.keys(settlements).map(Number)),
      )
      .withGraphFetched('entries');

    return bills.map(
      (bill): VatReturnDocument => ({
        side: 'purchases',
        date: toDate(bill.billDate),
        ...netAndVat(
          bill.total,
          bill.taxAmountWithheld,
          bill.exchangeRate,
          bill.entries,
          outside,
        ),
        total: bill.total,
        settlements: settlements[bill.id] || [],
      }),
    );
  }

  private async vendorCredits(
    range: [string, string],
    outside: OutsideTheScope,
  ) {
    const refunds = await this.refundVendorCreditModel()
      .query()
      .whereBetween('date', range);
    const applications = await this.vendorCreditApplications(range);
    const settlements = groupSettlements([
      ...refunds.map((refund) => ({
        id: refund.vendorCreditId,
        date: toDate(refund.date),
        amount: refund.amount,
      })),
      ...applications.map((application) => ({
        id: application.vendorCreditId,
        date: toDate(application.date),
        amount: application.amount,
      })),
    ]);
    const credits = await this.vendorCreditModel()
      .query()
      .whereNotNull('openedAt')
      .where((q) =>
        q
          .whereBetween('vendorCreditDate', range)
          .orWhereIn('id', Object.keys(settlements).map(Number)),
      )
      .withGraphFetched('entries');

    // Vendor credits reduce the value of purchases and the VAT reclaimed.
    return credits.map(
      (credit): VatReturnDocument => ({
        side: 'purchases',
        date: toDate(credit.vendorCreditDate),
        ...netAndVat(
          -credit.total,
          -credit.taxAmountWithheld,
          credit.exchangeRate,
          credit.entries,
          outside,
        ),
        total: credit.total,
        settlements: settlements[credit.id] || [],
      }),
    );
  }

  /**
   * Expenses, counting only the lines that name a tax rate (a 0% rate
   * included) other than the outside-the-scope rate. A line with no tax rate
   * is treated as outside the scope of VAT too, such as wages or bank charges,
   * and left out of box 7.
   */
  private async expenses(range: [string, string], outside: OutsideTheScope) {
    const expenses = await this.expenseModel()
      .query()
      .whereNotNull('publishedAt')
      .whereBetween('paymentDate', range)
      .withGraphFetched('categories');

    return expenses
      .map((expense) => {
        const lines = (expense.categories || []).filter(
          (c) => c.taxRateId && !outside.has(c.taxRateId),
        );
        if (lines.length === 0) return null;

        const vat = sumBy(lines, (c) => c.taxAmount || 0);
        const net = sumBy(lines, (c) =>
          expense.isInclusiveTax ? c.amount - (c.taxAmount || 0) : c.amount,
        );
        const rate = expense.exchangeRate || 1;

        // Paid when it is recorded.
        const document: VatReturnDocument = {
          side: 'purchases',
          date: toDate(expense.paymentDate),
          net: net * rate,
          vat: vat * rate,
          total: expense.totalAmount,
          settlements: [
            {
              date: toDate(expense.paymentDate),
              amount: expense.totalAmount,
            },
          ],
        };
        return document;
      })
      .filter(Boolean);
  }
}

/**
 * A document's figures in the base currency, net of its VAT. Document totals
 * include the VAT however it was entered, so the net is the total less it,
 * without the lines outside the scope of VAT.
 */
const netAndVat = (
  total: number,
  vat: number,
  exchangeRate: number,
  entries: ItemEntry[] | undefined,
  outside: OutsideTheScope,
) => {
  const rate = exchangeRate || 1;
  const tax = vat || 0;
  const net = netInScopeOfVat(
    total - tax,
    (entries || []).map((entry) => ({
      net: entry.totalExcludingTax,
      outsideTheScope: outside.has(entry.taxRateId),
    })),
  );
  return { net: net * rate, vat: tax * rate };
};

const groupSettlements = (
  rows: Array<{ id: number; date: string; amount: number }>,
): Settlements => {
  const settlements: Settlements = {};

  for (const { id, date, amount } of rows) {
    (settlements[id] ??= []).push({ date, amount });
  }
  return settlements;
};
