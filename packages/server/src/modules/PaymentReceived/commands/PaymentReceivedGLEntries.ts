import { Knex } from 'knex';
import { PaymentReceivedGL } from './PaymentReceivedGL';
import { PaymentReceived } from '../models/PaymentReceived';
import { LedgerStorageService } from '@/modules/Ledger/LedgerStorage.service';
import { Ledger } from '@/modules/Ledger/Ledger';
import { AccountRepository } from '@/modules/Accounts/repositories/Account.repository';
import { Injectable } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { Account } from '@/modules/Accounts/models/Account.model';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { InvoiceGL } from '@/modules/SaleInvoices/ledger/InvoiceGL';
import { ILedgerEntry } from '@/modules/Ledger/types/Ledger.types';

@Injectable()
export class PaymentReceivedGLEntries {
  constructor(
    private readonly ledgerStorage: LedgerStorageService,
    private readonly accountRepository: AccountRepository,
    private readonly tenancyContext: TenancyContext,

    @Inject(PaymentReceived.name)
    private readonly paymentReceivedModel: TenantModelProxy<
      typeof PaymentReceived
    >,
  ) {}

  /**
   * Writes payment GL entries to the storage.
   * @param {number} paymentReceiveId - Payment received id.
   * @param {Knex.Transaction} trx - Knex transaction.
   * @returns {Promise<void>}
   */
  public writePaymentGLEntries = async (
    paymentReceiveId: number,
    trx?: Knex.Transaction,
  ): Promise<void> => {
    // Retrieves the given tenant metadata.
    const tenantMeta = await this.tenancyContext.getTenantMetadata();

    // Retrieves the payment receive with associated entries.
    const paymentReceive = await this.paymentReceivedModel()
      .query(trx)
      .findById(paymentReceiveId)
      .withGraphFetched('entries.invoice.entries.item');

    // Retrives the payment receive ledger.
    const ledger = await this.getPaymentReceiveGLedger(
      paymentReceive,
      tenantMeta.baseCurrency,
      trx,
    );
    // Commit the ledger entries to the storage.
    await this.ledgerStorage.commit(ledger, trx);
  };

  /**
   * Reverts the given payment receive GL entries.
   * @param {number} paymentReceiveId - Payment received id.
   * @param {Knex.Transaction} trx - Knex transaction.
   */
  public revertPaymentGLEntries = async (
    paymentReceiveId: number,
    trx?: Knex.Transaction,
  ) => {
    await this.ledgerStorage.deleteByReference(
      paymentReceiveId,
      'PaymentReceive',
      trx,
    );
  };

  /**
   * Rewrites the given payment receive GL entries.
   * @param {number} paymentReceiveId - Payment received id.
   * @param {Knex.Transaction} trx - Knex transaction.
   */
  public rewritePaymentGLEntries = async (
    paymentReceiveId: number,
    trx?: Knex.Transaction,
  ) => {
    // Reverts the payment GL entries.
    await this.revertPaymentGLEntries(paymentReceiveId, trx);

    // Writes the payment GL entries.
    await this.writePaymentGLEntries(paymentReceiveId, trx);
  };

  /**
   * Retrieves the payment receive general ledger: the accrual entries (bank
   * against the debtor, and any exchange difference) and the cash-basis
   * entries (bank against the paid invoices' income and VAT).
   * @param {PaymentReceived} paymentReceive - Payment received, with its
   *   entries' invoices and their lines.
   * @param {string} baseCurrencyCode - Base currency code.
   * @param {Knex.Transaction} trx - Knex transaction.
   * @returns {Promise<Ledger>}
   */
  public getPaymentReceiveGLedger = async (
    paymentReceive: PaymentReceived,
    baseCurrencyCode: string,
    trx?: Knex.Transaction,
  ): Promise<Ledger> => {
    // Retrieve the A/R account of the given currency.
    const receivableAccount =
      await this.accountRepository.findOrCreateAccountReceivable(
        paymentReceive.currencyCode,
        {},
        trx,
      );
    // Exchange gain/loss account.
    const exGainLossAccount = (await this.accountRepository.findBySlug(
      'exchange-grain-loss',
    )) as Account;

    const invoicesEntries = await this.getInvoicesEntries(
      paymentReceive,
      receivableAccount.id,
      trx,
    );
    const paymentReceivedGL = new PaymentReceivedGL(paymentReceive)
      .setARAccountId(receivableAccount.id)
      .setExchangeGainOrLossAccountId(exGainLossAccount.id)
      .setBaseCurrencyCode(baseCurrencyCode)
      .setInvoicesEntries(invoicesEntries);

    return paymentReceivedGL.getLedger();
  };

  /**
   * The accrual ledger entries of each invoice the payment pays, built the
   * way the invoice posts them, by invoice id.
   * @param {PaymentReceived} paymentReceive
   * @param {number} ARAccountId
   * @param {Knex.Transaction} trx
   * @returns {Promise<Record<number, ILedgerEntry[]>>}
   */
  private getInvoicesEntries = async (
    paymentReceive: PaymentReceived,
    ARAccountId: number,
    trx?: Knex.Transaction,
  ): Promise<Record<number, ILedgerEntry[]>> => {
    const invoices = (paymentReceive.entries || [])
      .map((entry) => entry.invoice)
      .filter((invoice) => invoice?.entries);

    if (invoices.length === 0) return {};

    const taxPayableAccount =
      await this.accountRepository.findOrCreateTaxPayable({}, trx);
    const discountAccount =
      await this.accountRepository.findOrCreateDiscountAccount({}, trx);
    const otherChargesAccount =
      await this.accountRepository.findOrCreateOtherChargesAccount({}, trx);

    const invoicesEntries: Record<number, ILedgerEntry[]> = {};

    for (const invoice of invoices) {
      const invoiceGL = new InvoiceGL(invoice);

      invoiceGL.setARAccountId(ARAccountId);
      invoiceGL.setTaxPayableAccountId(taxPayableAccount.id);
      invoiceGL.setDiscountAccountId(discountAccount.id);
      invoiceGL.setOtherChargesAccountId(otherChargesAccount.id);

      invoicesEntries[invoice.id] = invoiceGL.getInvoiceGLEntries();
    }
    return invoicesEntries;
  };
}
