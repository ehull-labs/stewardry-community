import * as moment from 'moment';
import { sumBy } from 'lodash';
import { BillPayment } from '../models/BillPayment';
import { AccountNormal } from '@/interfaces/Account';
import { ILedgerEntry } from '@/modules/Ledger/types/Ledger.types';
import { Ledger } from '@/modules/Ledger/Ledger';
import { AccountingBasis } from '@/common/types/AccountingBasis';
import {
  getCashBasisDifferenceEntries,
  getCashBasisSettlementEntries,
  roundToPenny,
  settledShare,
} from '@/modules/Ledger/CashBasis';

export class BillPaymentGL {
  private billPayment: BillPayment;
  private APAccountId: number;
  private gainLossAccountId: number;
  private baseCurrency: string;
  private billsEntries: Record<number, ILedgerEntry[]> = {};

  constructor(billPayment: BillPayment) {
    this.billPayment = billPayment;
  }

  /**
   * Sets the A/P account ID.
   * @param {number} APAccountId -
   * @returns {BillPaymentGL}
   */
  setAPAccountId(APAccountId: number) {
    this.APAccountId = APAccountId;
    return this;
  }

  /**
   * Sets the gain/loss account ID.
   * @param {number} gainLossAccountId -
   * @returns {BillPaymentGL}
   */
  setGainLossAccountId(gainLossAccountId: number) {
    this.gainLossAccountId = gainLossAccountId;
    return this;
  }

  /**
   * Sets the base currency.
   * @param {string} baseCurrency -
   * @returns {BillPaymentGL}
   */
  setBaseCurrency(baseCurrency: string) {
    this.baseCurrency = baseCurrency;
    return this;
  }

  /**
   * Sets the accrual ledger entries of the paid bills, by bill id, which the
   * cash-basis entries are taken from.
   * @param {Record<number, ILedgerEntry[]>} billsEntries
   * @returns {BillPaymentGL}
   */
  setBillsEntries(billsEntries: Record<number, ILedgerEntry[]>) {
    this.billsEntries = billsEntries || {};
    return this;
  }

  /**
   * Retrieves the payment common entry.
   */
  private get paymentCommonEntry() {
    const formattedDate = moment(this.billPayment.paymentDate).format(
      'YYYY-MM-DD',
    );

    return {
      debit: 0,
      credit: 0,

      exchangeRate: this.billPayment.exchangeRate,
      currencyCode: this.billPayment.currencyCode,

      transactionId: this.billPayment.id,
      transactionType: 'BillPayment',

      transactionNumber: this.billPayment.paymentNumber,
      referenceNumber: this.billPayment.reference,

      date: formattedDate,
      createdAt: this.billPayment.createdAt,

      branchId: this.billPayment.branchId,
    };
  }

  /**
   * Calculates the payment total exchange gain/loss.
   * @param   {IBillPayment} paymentReceive - Payment receive with entries.
   * @returns {number}
   */
  private get paymentExGainOrLoss(): number {
    return sumBy(this.billPayment.entries, (entry) => {
      const paymentLocalAmount =
        entry.paymentAmount * this.billPayment.exchangeRate;
      const invoicePayment = entry.paymentAmount * entry.bill.exchangeRate;

      return invoicePayment - paymentLocalAmount;
    });
  }

  /**
   * Retrieves the payment exchange gain/loss entries.
   * @returns {ILedgerEntry[]}
   */
  private get paymentExGainOrLossEntries(): ILedgerEntry[] {
    const commonEntry = this.paymentCommonEntry;
    const totalExGainOrLoss = this.paymentExGainOrLoss;
    const absExGainOrLoss = Math.abs(totalExGainOrLoss);

    return totalExGainOrLoss
      ? [
          {
            ...commonEntry,
            currencyCode: this.baseCurrency,
            exchangeRate: 1,
            credit: totalExGainOrLoss > 0 ? absExGainOrLoss : 0,
            debit: totalExGainOrLoss < 0 ? absExGainOrLoss : 0,
            accountId: this.gainLossAccountId,
            index: 2,
            indexGroup: 20,
            accountNormal: AccountNormal.DEBIT,
            basis: AccountingBasis.Accrual,
          },
          {
            ...commonEntry,
            currencyCode: this.baseCurrency,
            exchangeRate: 1,
            debit: totalExGainOrLoss > 0 ? absExGainOrLoss : 0,
            credit: totalExGainOrLoss < 0 ? absExGainOrLoss : 0,
            accountId: this.APAccountId,
            index: 3,
            accountNormal: AccountNormal.DEBIT,
            basis: AccountingBasis.Accrual,
          },
        ]
      : [];
  }

  /**
   * Retrieves the payment deposit GL entry.
   * @param   {IBillPayment} billPayment
   * @returns {ILedgerEntry}
   */
  private get paymentGLEntry(): ILedgerEntry {
    const commonEntry = this.paymentCommonEntry;

    return {
      ...commonEntry,
      credit: this.billPayment.localAmount,
      accountId: this.billPayment.paymentAccountId,
      accountNormal: AccountNormal.DEBIT,
      index: 2,
    };
  }

  /**
   * Retrieves the payment GL payable entry.
   * @returns {ILedgerEntry}
   */
  private get paymentGLPayableEntry(): ILedgerEntry {
    const commonEntry = this.paymentCommonEntry;

    return {
      ...commonEntry,
      exchangeRate: this.billPayment.exchangeRate,
      debit: this.billPayment.localAmount,
      contactId: this.billPayment.vendorId,
      accountId: this.APAccountId,
      accountNormal: AccountNormal.CREDIT,
      index: 1,
      // On cash basis the payment settles costs, not the creditor.
      basis: AccountingBasis.Accrual,
    };
  }

  /**
   * The cash-basis entries: each paid bill's costs, VAT, discount and
   * adjustment by the share of it paid, dated on the payment. The bank line is
   * shared with the accrual basis, so these stand where the creditor line does.
   * @returns {ILedgerEntry[]}
   */
  private get cashBasisEntries(): ILedgerEntry[] {
    const common = { ...this.paymentCommonEntry, basis: AccountingBasis.Cash };
    const settlements = (this.billPayment.entries || []).flatMap((entry) =>
      entry.bill
        ? getCashBasisSettlementEntries({
            documentEntries: this.billsEntries[entry.billId] || [],
            isControlEntry: (line) => line.accountId === this.APAccountId,
            share: settledShare(entry.paymentAmount, entry.bill.total),
            common,
          })
        : [],
    );
    const payableEntry = {
      ...common,
      accountId: this.APAccountId,
      contactId: this.billPayment.vendorId,
      accountNormal: AccountNormal.CREDIT,
      index: 1,
      indexGroup: 50,
    };
    // The bank paid out: the cash lines net to a debit of the same amount.
    const expected = -this.billPayment.localAmount;

    // Nothing to bring across: the whole amount is paid ahead to the vendor.
    if (settlements.length === 0) {
      return getCashBasisDifferenceEntries([], expected, payableEntry);
    }
    const appliedAmount = sumBy(this.billPayment.entries, 'paymentAmount');
    const unapplied = getCashBasisDifferenceEntries(
      [],
      -roundToPenny(
        (this.billPayment.amount - appliedAmount) *
          this.billPayment.exchangeRate,
      ),
      payableEntry,
    );
    const exchangeDifference = getCashBasisDifferenceEntries(
      [...settlements, ...unapplied],
      expected,
      {
        ...common,
        currencyCode: this.baseCurrency,
        exchangeRate: 1,
        accountId: this.gainLossAccountId,
        accountNormal: AccountNormal.DEBIT,
        index: 2,
        indexGroup: 50,
      },
    );
    return [...settlements, ...unapplied, ...exchangeDifference];
  }

  /**
   * Retrieves the payment GL entries.
   * @param   {IBillPayment} billPayment
   * @param   {number} APAccountId
   * @returns {ILedgerEntry[]}
   */
  private get paymentGLEntries(): ILedgerEntry[] {
    // Retrieves the payment deposit entry.
    const paymentEntry = this.paymentGLEntry;

    // Retrieves the payment debit A/R entry.
    const payableEntry = this.paymentGLPayableEntry;

    // Retrieves the exchange gain/loss entries.
    const exGainLossEntries = this.paymentExGainOrLossEntries;

    return [
      paymentEntry,
      payableEntry,
      ...exGainLossEntries,
      ...this.cashBasisEntries,
    ];
  }

  /**
   * Retrieves the bill payment ledger.
   * @param   {IBillPayment} billPayment
   * @param   {number} APAccountId
   * @returns {Ledger}
   */
  public getBillPaymentLedger(): Ledger {
    const entries = this.paymentGLEntries;

    return new Ledger(entries);
  }
}
