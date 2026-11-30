import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { Knex } from 'knex';
import { events } from '@/common/events/events';
import { PlanFeature } from './PlanEntitlements.service';
import { PlanLimitsService } from './PlanLimits.service';
import {
  COUNTED_ACCOUNT_TYPES,
  PLAN_USAGE_COUNTERS,
} from './PlanUsage.service';

/**
 * Checks the plan as new work is created. These run inside the creating
 * transaction, before the insert, so a refusal stops the whole operation, from
 * whichever door it came in: the API, an import or a conversion.
 *
 * Only creating is checked: a document made while the plan had a feature stays
 * editable, tags and currency included, after the plan loses it.
 */

/** A new document's DTO, as far as these checks look at it. */
interface NewDocumentDTO {
  customerId?: number;
  vendorId?: number;
  branchId?: number | null;
  warehouseId?: number | null;
  entries?: Array<{ branchId?: number | null; warehouseId?: number | null }>;
}
@Injectable()
export class PlanLimitsSubscriber {
  constructor(private readonly planLimits: PlanLimitsService) {}

  @OnEvent(events.saleInvoice.onCreating, { suppressErrors: false })
  async onInvoiceCreating({
    saleInvoiceDTO,
    trx,
  }: {
    saleInvoiceDTO: NewDocumentDTO;
    trx?: Knex.Transaction;
  }) {
    await this.assertNewDocument(saleInvoiceDTO, trx);
    await this.planLimits.assertCanCreate(
      PLAN_USAGE_COUNTERS.InvoicesPerMonth,
      trx,
    );
  }

  @OnEvent(events.bill.onCreating, { suppressErrors: false })
  async onBillCreating({
    billDTO,
    trx,
  }: {
    billDTO: NewDocumentDTO;
    trx?: Knex.Transaction;
  }) {
    await this.assertNewDocument(billDTO, trx);
    await this.planLimits.assertCanCreate(
      PLAN_USAGE_COUNTERS.BillsPerMonth,
      trx,
    );
  }

  @OnEvent(events.saleEstimate.onCreating, { suppressErrors: false })
  async onEstimateCreating({
    estimateDTO,
    trx,
  }: {
    estimateDTO: NewDocumentDTO;
    trx?: Knex.Transaction;
  }) {
    await this.assertNewDocument(estimateDTO, trx);
  }

  @OnEvent(events.saleReceipt.onCreating, { suppressErrors: false })
  async onReceiptCreating({
    saleReceiptDTO,
    trx,
  }: {
    saleReceiptDTO: NewDocumentDTO;
    trx?: Knex.Transaction;
  }) {
    await this.assertNewDocument(saleReceiptDTO, trx);
    await this.planLimits.assertCanCreate(
      PLAN_USAGE_COUNTERS.InvoicesPerMonth,
      trx,
    );
  }

  @OnEvent(events.creditNote.onCreating, { suppressErrors: false })
  async onCreditNoteCreating({
    creditNoteDTO,
    trx,
  }: {
    creditNoteDTO: NewDocumentDTO;
    trx?: Knex.Transaction;
  }) {
    await this.assertNewDocument(creditNoteDTO, trx);
  }

  @OnEvent(events.paymentReceive.onCreating, { suppressErrors: false })
  async onPaymentReceivedCreating({
    paymentReceiveDTO,
    trx,
  }: {
    paymentReceiveDTO: NewDocumentDTO;
    trx?: Knex.Transaction;
  }) {
    await this.assertNewDocument(paymentReceiveDTO, trx);
  }

  @OnEvent(events.vendorCredit.onCreating, { suppressErrors: false })
  async onVendorCreditCreating({
    vendorCreditCreateDTO,
    trx,
  }: {
    vendorCreditCreateDTO: NewDocumentDTO;
    trx?: Knex.Transaction;
  }) {
    await this.assertNewDocument(vendorCreditCreateDTO, trx);
  }

  @OnEvent(events.billPayment.onCreating, { suppressErrors: false })
  async onBillPaymentCreating({
    billPaymentDTO,
    trx,
  }: {
    billPaymentDTO: NewDocumentDTO;
    trx?: Knex.Transaction;
  }) {
    await this.assertNewDocument(billPaymentDTO, trx);
  }

  @OnEvent(events.cashflow.onTransactionCreating, { suppressErrors: false })
  async onBankTransactionCreating({
    newTransactionDTO,
  }: {
    newTransactionDTO: NewDocumentDTO;
  }) {
    await this.planLimits.assertNewDocumentTags(newTransactionDTO);
  }

  @OnEvent(events.warehouseTransfer.onCreate, { suppressErrors: false })
  async onWarehouseTransferCreating() {
    await this.planLimits.assertFeature(PlanFeature.Warehouses);
  }

  @OnEvent(events.accounts.onCreating, { suppressErrors: false })
  async onAccountCreating({
    accountDTO,
    trx,
  }: {
    accountDTO: { accountType: string; currencyCode?: string };
    trx?: Knex.Transaction;
  }) {
    await this.planLimits.assertCurrencyAllowed(accountDTO.currencyCode);

    if (COUNTED_ACCOUNT_TYPES.includes(accountDTO.accountType)) {
      await this.planLimits.assertCanCreate(
        PLAN_USAGE_COUNTERS.BankAccounts,
        trx,
      );
    }
  }

  @OnEvent(events.item.onCreating, { suppressErrors: false })
  async onItemCreating({ itemDTO }: { itemDTO: { type?: string } }) {
    if (itemDTO.type === 'inventory') {
      await this.planLimits.assertFeature(PlanFeature.Inventory);
    }
  }

  @OnEvent(events.item.onEditing, { suppressErrors: false })
  async onItemEditing({
    itemDTO,
    oldItem,
  }: {
    itemDTO: { type?: string };
    oldItem: { type?: string };
  }) {
    if (itemDTO.type === 'inventory' && oldItem.type !== 'inventory') {
      await this.planLimits.assertFeature(PlanFeature.Inventory);
    }
  }

  @OnEvent(events.inventoryAdjustment.onQuickCreating, {
    suppressErrors: false,
  })
  async onInventoryAdjustmentCreating({
    quickAdjustmentDTO,
  }: {
    quickAdjustmentDTO?: NewDocumentDTO;
  } = {}) {
    await this.planLimits.assertFeature(PlanFeature.Inventory);
    await this.planLimits.assertNewDocumentTags(quickAdjustmentDTO);
  }

  @OnEvent(events.customers.onCreating, { suppressErrors: false })
  async onCustomerCreating({
    customerDTO,
  }: {
    customerDTO: { currencyCode?: string };
  }) {
    await this.planLimits.assertCurrencyAllowed(customerDTO.currencyCode);
  }

  @OnEvent(events.vendors.onCreating, { suppressErrors: false })
  async onVendorCreating({
    vendorDTO,
  }: {
    vendorDTO: { currencyCode?: string };
  }) {
    await this.planLimits.assertCurrencyAllowed(vendorDTO.currencyCode);
  }

  @OnEvent(events.expenses.onCreating, { suppressErrors: false })
  async onExpenseCreating({
    expenseDTO,
    trx,
  }: {
    expenseDTO: { currencyCode?: string; branchId?: number | null };
    trx?: Knex.Transaction;
  }) {
    await this.planLimits.assertCurrencyAllowed(expenseDTO.currencyCode);
    await this.planLimits.assertNewDocumentTags(expenseDTO);
    await this.planLimits.assertCanCreate(
      PLAN_USAGE_COUNTERS.BillsPerMonth,
      trx,
    );
  }

  @OnEvent(events.manualJournals.onCreating, { suppressErrors: false })
  async onManualJournalCreating({
    manualJournalDTO,
  }: {
    manualJournalDTO: { currencyCode?: string; branchId?: number | null };
  }) {
    await this.planLimits.assertCurrencyAllowed(manualJournalDTO.currencyCode);
    await this.planLimits.assertNewDocumentTags(manualJournalDTO);
  }

  /**
   * A new document for a contact in another currency, or tagged with a branch
   * or warehouse, needs those features in the plan.
   */
  private async assertNewDocument(dto: NewDocumentDTO, trx?: Knex.Transaction) {
    if (!dto) {
      return;
    }
    await this.planLimits.assertContactCurrencyAllowed(
      dto.customerId ?? dto.vendorId,
      trx,
    );
    await this.planLimits.assertNewDocumentTags(dto);
  }
}
