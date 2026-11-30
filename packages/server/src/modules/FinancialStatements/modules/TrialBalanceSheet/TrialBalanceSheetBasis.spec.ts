import { AccountingBasis } from '@/common/types/AccountingBasis';
import { Ledger } from '@/modules/Ledger/Ledger';
import { ILedgerEntry } from '@/modules/Ledger/types/Ledger.types';
import { ItemEntry } from '@/modules/TransactionItemEntry/models/ItemEntry';
import { SaleInvoice } from '@/modules/SaleInvoices/models/SaleInvoice';
import { InvoiceGL } from '@/modules/SaleInvoices/ledger/InvoiceGL';
import { PaymentReceived } from '@/modules/PaymentReceived/models/PaymentReceived';
import { PaymentReceivedGL } from '@/modules/PaymentReceived/commands/PaymentReceivedGL';
import { TrialBalanceSheet } from './TrialBalanceSheet';

/**
 * The trial balance of a worked example on each basis: an invoice of
 * £1,000 + £200 VAT raised in March, £600 of it paid in April. The ledger is
 * what the writers post; the basis filter is what the repository's query
 * applies (rows of the basis, and rows on both).
 */
const AR = 1;
const BANK = 2;
const SALES = 3;
const VAT = 4;

const accounts = [
  { id: AR, name: 'Debtors', code: '1100', accountNormal: 'debit' },
  { id: BANK, name: 'Bank', code: '1200', accountNormal: 'debit' },
  { id: SALES, name: 'Sales', code: '4000', accountNormal: 'credit' },
  { id: VAT, name: 'VAT', code: '2200', accountNormal: 'credit' },
].map((account) => ({ parentAccountId: null, ...account }));

const normalOf = (accountId: number) =>
  accounts.find((a) => a.id === accountId).accountNormal;

const invoice = SaleInvoice.fromJson({
  id: 1,
  customerId: 9,
  currencyCode: 'GBP',
  exchangeRate: 1,
  invoiceDate: '2025-03-15',
  balance: 1000,
  taxAmountWithheld: 200,
  isInclusiveTax: false,
  discount: 0,
  discountType: 'amount',
  adjustment: 0,
  entries: [
    ItemEntry.fromJson({
      quantity: 1,
      rate: 1000,
      discount: 0,
      taxRate: 20,
      taxRateId: 1,
      sellAccountId: SALES,
      isInclusiveTax: false,
    } as any),
  ],
} as any);

const invoiceGL = new InvoiceGL(invoice);
invoiceGL.setARAccountId(AR);
invoiceGL.setTaxPayableAccountId(VAT);
invoiceGL.setDiscountAccountId(SALES);
invoiceGL.setOtherChargesAccountId(SALES);
const invoiceEntries = invoiceGL.getInvoiceGLEntries();

const payment = PaymentReceived.fromJson({
  id: 1,
  customerId: 9,
  currencyCode: 'GBP',
  exchangeRate: 1,
  paymentDate: '2025-04-10',
  amount: 600,
  depositAccountId: BANK,
  entries: [{ invoiceId: 1, paymentAmount: 600, invoice }],
} as any);
const paymentEntries = new PaymentReceivedGL(payment)
  .setARAccountId(AR)
  .setExchangeGainOrLossAccountId(SALES)
  .setBaseCurrencyCode('GBP')
  .setInvoicesEntries({ 1: invoiceEntries })
  .GLEntries();

const rowsOn = (basis: AccountingBasis, toDate: string) =>
  [...invoiceEntries, ...paymentEntries]
    .filter((e: ILedgerEntry) => !e.basis || e.basis === basis)
    .filter((e) => String(e.date) <= toDate)
    .map((e) => ({ ...e, account: { accountNormal: normalOf(e.accountId) } }));

const trialBalance = (basis: AccountingBasis, toDate: string): any => {
  const rows = rowsOn(basis, toDate);
  const repository: any = {
    accounts,
    accountsDepGraph: { dependenciesOf: () => [] },
    totalAccountsLedger: Ledger.fromTransactions(rows as any),
    periodAccountsLedger: Ledger.fromTransactions(rows as any),
  };
  return new TrialBalanceSheet(
    { fromDate: '2025-01-01', toDate, numberFormat: {}, basis } as any,
    repository,
    { baseCurrency: 'GBP', dateFormat: 'DD MMM YYYY' } as any,
  );
};

describe('Trial balance on each basis', () => {
  it('shows the invoice in March on accrual and nothing on cash', () => {
    const accrual = trialBalance(AccountingBasis.Accrual, '2025-03-31');
    const cash = trialBalance(AccountingBasis.Cash, '2025-03-31');

    expect(accrual.getClosingAccountCredit(SALES)).toBe(1000);
    expect(accrual.getClosingAccountDebit(AR)).toBe(1200);
    expect(cash.getClosingAccountCredit(SALES)).toBe(0);
    expect(cash.getClosingAccountCredit(VAT)).toBe(0);
  });

  it('shows what was received by April on cash basis, net of VAT', () => {
    const cash = trialBalance(AccountingBasis.Cash, '2025-04-30');

    expect(cash.getClosingAccountCredit(SALES)).toBe(500);
    expect(cash.getClosingAccountCredit(VAT)).toBe(100);
    expect(cash.getClosingAccountDebit(BANK)).toBe(600);
    expect(cash.getClosingAccountDebit(AR)).toBe(0);
  });

  it('balances on both bases', () => {
    for (const basis of [AccountingBasis.Accrual, AccountingBasis.Cash]) {
      const { total } = trialBalance(basis, '2025-04-30').reportData();

      expect(total.credit).toBeCloseTo(total.debit, 6);
      expect(total.credit).toBeGreaterThan(0);
    }
  });
});
