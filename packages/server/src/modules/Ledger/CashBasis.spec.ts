import { sumBy } from 'lodash';
import { AccountingBasis } from '@/common/types/AccountingBasis';
import { ItemEntry } from '@/modules/TransactionItemEntry/models/ItemEntry';
import { SaleInvoice } from '@/modules/SaleInvoices/models/SaleInvoice';
import { InvoiceGL } from '@/modules/SaleInvoices/ledger/InvoiceGL';
import { PaymentReceived } from '@/modules/PaymentReceived/models/PaymentReceived';
import { PaymentReceivedGL } from '@/modules/PaymentReceived/commands/PaymentReceivedGL';
import { Bill } from '@/modules/Bills/models/Bill';
import { BillGL } from '@/modules/Bills/commands/BillsGL';
import { BillPayment } from '@/modules/BillPayments/models/BillPayment';
import { BillPaymentGL } from '@/modules/BillPayments/commands/BillPaymentGL';
import { ILedgerEntry } from './types/Ledger.types';
import {
  apportionLines,
  getCashBasisSettlementEntries,
  settledShare,
} from './CashBasis';
import { isEntryAffectingBalance } from './Ledger';

// Accounts of the worked example.
const AR = 1;
const AP = 2;
const BANK = 3;
const SALES = 4;
const VAT = 5;
const DISCOUNT = 6;
const OTHER_CHARGES = 7;
const EXCHANGE = 8;
const STATIONERY = 9;
const PURCHASE_DISCOUNT = 10;
const OTHER_EXPENSES = 11;

/**
 * The entries a report on the given basis reads: its own and the shared ones.
 */
const onBasis = (entries: ILedgerEntry[], basis: AccountingBasis) =>
  entries.filter((e) => !e.basis || e.basis === basis);

const net = (entries: ILedgerEntry[], accountId: number) =>
  sumBy(
    entries.filter((e) => e.accountId === accountId),
    (e) => e.credit - e.debit,
  );

const balanced = (entries: ILedgerEntry[]) =>
  Math.abs(sumBy(entries, (e) => e.credit - e.debit)) < 0.000001;

/**
 * £1,000 of stationery sold plus 20% VAT, invoiced on 15 March.
 */
const buildInvoice = (overrides: Record<string, any> = {}) =>
  SaleInvoice.fromJson({
    id: 100,
    customerId: 50,
    currencyCode: 'GBP',
    exchangeRate: 1,
    invoiceDate: '2025-03-15',
    invoiceNo: 'INV-1',
    balance: 1000,
    taxAmountWithheld: 200,
    isInclusiveTax: false,
    discount: 0,
    discountType: 'amount',
    adjustment: 0,
    entries: [
      ItemEntry.fromJson({
        itemId: 1,
        quantity: 1,
        rate: 1000,
        discount: 0,
        taxRate: 20,
        taxRateId: 1,
        sellAccountId: SALES,
        isInclusiveTax: false,
      } as any),
    ],
    ...overrides,
  } as any);

const invoiceEntries = (invoice: SaleInvoice) => {
  const gl = new InvoiceGL(invoice);
  gl.setARAccountId(AR);
  gl.setTaxPayableAccountId(VAT);
  gl.setDiscountAccountId(DISCOUNT);
  gl.setOtherChargesAccountId(OTHER_CHARGES);
  return gl.getInvoiceGLEntries();
};

const buildPayment = (
  invoice: SaleInvoice,
  paymentAmount: number,
  overrides: Record<string, any> = {},
) =>
  PaymentReceived.fromJson({
    id: 200,
    customerId: 50,
    currencyCode: invoice.currencyCode,
    exchangeRate: 1,
    paymentDate: '2025-04-10',
    paymentReceiveNo: 'PAY-1',
    amount: paymentAmount,
    depositAccountId: BANK,
    entries: [{ invoiceId: invoice.id, paymentAmount, invoice }],
    ...overrides,
  } as any);

const paymentEntries = (payment: PaymentReceived, invoice: SaleInvoice) =>
  new PaymentReceivedGL(payment)
    .setARAccountId(AR)
    .setExchangeGainOrLossAccountId(EXCHANGE)
    .setBaseCurrencyCode('GBP')
    .setInvoicesEntries({ [invoice.id]: invoiceEntries(invoice) })
    .GLEntries();

describe('apportionLines', () => {
  it('scales the lines to the target and keeps it to the penny', () => {
    const lines = [
      { debit: 0, credit: 333.33 },
      { debit: 0, credit: 333.33 },
      { debit: 0, credit: 333.34 },
    ];
    const scaled = apportionLines(lines, 100);

    expect(sumBy(scaled, 'credit')).toBeCloseTo(100, 10);
    scaled.forEach((line) => expect(line.credit).toBeCloseTo(33.33, 1));
  });

  it('returns nothing when there is nothing to share', () => {
    expect(apportionLines([{ debit: 0, credit: 100 }], 0)).toEqual([]);
    expect(apportionLines([], 100)).toEqual([]);
  });

  it('never turns the lines the other way', () => {
    expect(apportionLines([{ debit: 0, credit: 100 }], -50)).toEqual([]);
  });
});

describe('settledShare', () => {
  it('is the settled part of the document, never above the whole', () => {
    expect(settledShare(600, 1200)).toBe(0.5);
    expect(settledShare(1500, 1200)).toBe(1);
    expect(settledShare(100, 0)).toBe(0);
  });
});

describe('getCashBasisSettlementEntries', () => {
  it('moves the document lines less its control line to the settlement', () => {
    const entries = getCashBasisSettlementEntries({
      documentEntries: invoiceEntries(buildInvoice()),
      isControlEntry: (e) => e.accountId === AR,
      share: 0.5,
      common: { date: '2025-04-10', transactionType: 'PaymentReceive' },
    });

    expect(entries.every((e) => e.basis === AccountingBasis.Cash)).toBe(true);
    expect(entries.every((e) => e.date === '2025-04-10')).toBe(true);
    expect(entries.some((e) => e.accountId === AR)).toBe(false);
    expect(net(entries, SALES)).toBeCloseTo(500);
    expect(net(entries, VAT)).toBeCloseTo(100);
  });
});

describe('Invoice paid in part: cash and accrual', () => {
  const invoice = buildInvoice();
  const invoiceGL = invoiceEntries(invoice);
  const paymentGL = paymentEntries(buildPayment(invoice, 600), invoice);
  const all = [...invoiceGL, ...paymentGL];

  const inMonth = (entries: ILedgerEntry[], month: string) =>
    entries.filter((e) => String(e.date).startsWith(month));

  it('flags the invoice accrual only', () => {
    expect(invoiceGL.every((e) => e.basis === AccountingBasis.Accrual)).toBe(
      true,
    );
  });

  it('shares the bank line between both bases', () => {
    const bank = paymentGL.filter((e) => e.accountId === BANK);

    expect(bank).toHaveLength(1);
    expect(bank[0].basis ?? null).toBeNull();
    expect(bank[0].debit).toBe(600);
  });

  it('counts the income in March on accrual basis', () => {
    const accrual = onBasis(all, AccountingBasis.Accrual);

    expect(net(inMonth(accrual, '2025-03'), SALES)).toBeCloseTo(1000);
    expect(net(inMonth(accrual, '2025-04'), SALES)).toBeCloseTo(0);
    expect(net(accrual, VAT)).toBeCloseTo(200);
    expect(net(accrual, AR)).toBeCloseTo(-600);
  });

  it('counts the income paid in April on cash basis, net of VAT', () => {
    const cash = onBasis(all, AccountingBasis.Cash);

    expect(net(inMonth(cash, '2025-03'), SALES)).toBeCloseTo(0);
    expect(net(inMonth(cash, '2025-04'), SALES)).toBeCloseTo(500);
    // VAT on the cash scheme: due on what was received.
    expect(net(cash, VAT)).toBeCloseTo(100);
    expect(net(cash, AR)).toBeCloseTo(0);
    expect(net(cash, BANK)).toBeCloseTo(-600);
  });

  it('balances on both bases', () => {
    expect(balanced(onBasis(all, AccountingBasis.Accrual))).toBe(true);
    expect(balanced(onBasis(all, AccountingBasis.Cash))).toBe(true);
  });

  it('leaves the stored balances to the accrual entries', () => {
    const affecting = paymentGL.filter(isEntryAffectingBalance);

    expect(affecting.every((e) => e.basis !== AccountingBasis.Cash)).toBe(true);
    expect(affecting).toHaveLength(2);
  });

  it('pays the rest in May and reaches the accrual totals', () => {
    const second = paymentEntries(
      buildPayment(invoice, 600, { id: 201, paymentDate: '2025-05-02' }),
      invoice,
    );
    const cash = onBasis([...all, ...second], AccountingBasis.Cash);

    expect(net(inMonth(cash, '2025-05'), SALES)).toBeCloseTo(500);
    expect(net(cash, SALES)).toBeCloseTo(1000);
    expect(net(cash, VAT)).toBeCloseTo(200);
  });
});

describe('Invoice with a document discount and an adjustment', () => {
  // £1,000 + VAT, a 10% document discount, plus £5 of carriage.
  const invoice = buildInvoice({
    discount: 10,
    discountType: 'percentage',
    taxAmountWithheld: 180,
    adjustment: 5,
  });
  const invoiceGL = invoiceEntries(invoice);

  it('brings every line across in proportion and balances', () => {
    // Total: 1000 - 100 + 5 + 180 = 1085; half paid.
    expect(invoice.total).toBe(1085);

    const paymentGL = paymentEntries(buildPayment(invoice, 542.5), invoice);
    const cash = onBasis([...invoiceGL, ...paymentGL], AccountingBasis.Cash);

    expect(net(cash, SALES)).toBeCloseTo(500);
    expect(net(cash, DISCOUNT)).toBeCloseTo(-50);
    expect(net(cash, VAT)).toBeCloseTo(90);
    expect(net(cash, OTHER_CHARGES)).toBeCloseTo(2.5);
    expect(balanced(cash)).toBe(true);
  });
});

describe('Foreign currency invoice', () => {
  // $1,200 including VAT at 0.80, paid at 0.75.
  const invoice = buildInvoice({ currencyCode: 'USD', exchangeRate: 0.8 });

  it('keeps VAT at the invoice rate and books the difference as exchange', () => {
    const payment = buildPayment(invoice, 1200, { exchangeRate: 0.75 });
    const paymentGL = paymentEntries(payment, invoice);
    const all = [...invoiceEntries(invoice), ...paymentGL];
    const cash = onBasis(all, AccountingBasis.Cash);
    const accrual = onBasis(all, AccountingBasis.Accrual);

    expect(net(cash, VAT)).toBeCloseTo(160);
    expect(net(cash, SALES)).toBeCloseTo(800);
    expect(net(cash, EXCHANGE)).toBeCloseTo(-60);
    expect(net(accrual, EXCHANGE)).toBeCloseTo(-60);
    expect(balanced(cash)).toBe(true);
    expect(balanced(accrual)).toBe(true);
  });
});

describe('Payment applied to nothing', () => {
  it('leaves the amount with the customer on cash basis', () => {
    const invoice = buildInvoice();
    const payment = buildPayment(invoice, 0, { amount: 300, entries: [] });
    const paymentGL = paymentEntries(payment, invoice);
    const cash = onBasis(paymentGL, AccountingBasis.Cash);

    expect(net(cash, AR)).toBeCloseTo(300);
    expect(balanced(cash)).toBe(true);
  });
});

/**
 * £500 of stationery plus 20% VAT, billed on 20 March.
 */
const buildBill = () =>
  Bill.fromJson({
    id: 300,
    vendorId: 60,
    currencyCode: 'GBP',
    exchangeRate: 1,
    billDate: '2025-03-20',
    billNumber: 'B-1',
    amount: 500,
    taxAmountWithheld: 100,
    isInclusiveTax: false,
    discount: 0,
    discountType: 'amount',
    adjustment: 0,
    locatedLandedCosts: [],
    entries: [
      ItemEntry.fromJson({
        itemId: 2,
        quantity: 1,
        rate: 500,
        discount: 0,
        taxRate: 20,
        taxRateId: 1,
        costAccountId: STATIONERY,
        isInclusiveTax: false,
        allocatedCostEntries: [],
        item: { type: 'service' },
      } as any),
    ],
  } as any);

describe('Bill paid later', () => {
  const bill = buildBill();
  const billGL = new BillGL(bill)
    .setPayableAccountId(AP)
    .setTaxPayableAccountId(VAT)
    .setPurchaseDiscountAccountId(PURCHASE_DISCOUNT)
    .setOtherExpensesAccountId(OTHER_EXPENSES)
    .getBillLedger()
    .getEntries();

  const payment = BillPayment.fromJson({
    id: 400,
    vendorId: 60,
    currencyCode: 'GBP',
    exchangeRate: 1,
    paymentDate: '2025-04-05',
    paymentNumber: 'BP-1',
    amount: 600,
    paymentAccountId: BANK,
    entries: [{ billId: bill.id, paymentAmount: 600, bill }],
  } as any);
  const paymentGL = new BillPaymentGL(payment)
    .setAPAccountId(AP)
    .setGainLossAccountId(EXCHANGE)
    .setBaseCurrency('GBP')
    .setBillsEntries({ [bill.id]: billGL })
    .getBillPaymentLedger()
    .getEntries();
  const all = [...billGL, ...paymentGL];

  it('counts the cost in March on accrual and April on cash', () => {
    const accrual = onBasis(all, AccountingBasis.Accrual);
    const cash = onBasis(all, AccountingBasis.Cash);
    const march = (entries: ILedgerEntry[]) =>
      entries.filter((e) => String(e.date).startsWith('2025-03'));

    expect(net(march(accrual), STATIONERY)).toBeCloseTo(-500);
    expect(net(march(cash), STATIONERY)).toBeCloseTo(0);
    expect(net(cash, STATIONERY)).toBeCloseTo(-500);
    // VAT reclaimed on what was paid.
    expect(net(cash, VAT)).toBeCloseTo(-100);
    expect(net(cash, AP)).toBeCloseTo(0);
  });

  it('balances on both bases', () => {
    expect(balanced(onBasis(all, AccountingBasis.Accrual))).toBe(true);
    expect(balanced(onBasis(all, AccountingBasis.Cash))).toBe(true);
  });
});
