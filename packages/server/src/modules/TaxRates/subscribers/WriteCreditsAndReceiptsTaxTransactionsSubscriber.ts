import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { events } from '@/common/events/events';
import { WriteTaxTransactionsItemEntries } from '../WriteTaxTransactionsItemEntries';

/**
 * Keeps the tax transactions of credit notes, vendor credits and sale receipts
 * in step with their entries, as invoices and bills do.
 */
@Injectable()
export class WriteCreditsAndReceiptsTaxTransactionsSubscriber {
  constructor(
    private readonly writeTaxTransactions: WriteTaxTransactionsItemEntries,
  ) {}

  private rewrite(document, referenceType: string, trx) {
    const entries = document.entries.map((entry) => ({
      ...entry,
      referenceType,
      referenceId: document.id,
    }));
    return this.writeTaxTransactions.rewriteTaxRateTransactionsFromItemEntries(
      entries,
      referenceType,
      document.id,
      trx,
    );
  }

  private remove(id: number, referenceType: string, trx) {
    return this.writeTaxTransactions.removeTaxTransactionsFromItemEntries(
      id,
      referenceType,
      trx,
    );
  }

  @OnEvent(events.creditNote.onCreated)
  @OnEvent(events.creditNote.onEdited)
  async onCreditNoteWritten({ creditNote, trx }) {
    await this.rewrite(creditNote, 'CreditNote', trx);
  }

  @OnEvent(events.creditNote.onDeleted)
  async onCreditNoteDeleted({ creditNoteId, trx }) {
    await this.remove(creditNoteId, 'CreditNote', trx);
  }

  @OnEvent(events.vendorCredit.onCreated)
  @OnEvent(events.vendorCredit.onEdited)
  async onVendorCreditWritten({ vendorCredit, trx }) {
    await this.rewrite(vendorCredit, 'VendorCredit', trx);
  }

  @OnEvent(events.vendorCredit.onDeleted)
  async onVendorCreditDeleted({ vendorCreditId, trx }) {
    await this.remove(vendorCreditId, 'VendorCredit', trx);
  }

  @OnEvent(events.saleReceipt.onCreated)
  @OnEvent(events.saleReceipt.onEdited)
  async onSaleReceiptWritten({ saleReceipt, trx }) {
    await this.rewrite(saleReceipt, 'SaleReceipt', trx);
  }

  @OnEvent(events.saleReceipt.onDeleted)
  async onSaleReceiptDeleted({ saleReceiptId, trx }) {
    await this.remove(saleReceiptId, 'SaleReceipt', trx);
  }
}
