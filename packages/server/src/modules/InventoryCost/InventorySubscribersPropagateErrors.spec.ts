import { Test } from '@nestjs/testing';
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { EVENT_LISTENER_METADATA } from '@nestjs/event-emitter/dist/constants';
import { events } from '@/common/events/events';
import { BillWriteInventoryTransactionsSubscriber } from '../Bills/subscribers/BillWriteInventoryTransactionsSubscriber';
import { BillInventoryTransactions } from '../Bills/commands/BillInventoryTransactions';
import { SaleInvoiceWriteInventoryTransactionsSubscriber } from '../SaleInvoices/subscribers/InvoiceWriteInventoryTransactions';
import { CreditNoteInventoryTransactionsSubscriber } from '../CreditNotes/subscribers/CreditNoteInventoryTransactionsSubscriber';
import { VendorCreditInventoryTransactionsSubscriber } from '../VendorCredit/subscribers/VendorCreditInventoryTransactionsSusbcriber';
import { SaleReceiptInventoryTransactionsSubscriber } from '../SaleReceipts/inventory/SaleReceiptWriteInventoryTransactions';
import { LandedCostInventoryTransactionsSubscriber } from '../BillLandedCosts/commands/LandedCostInventoryTransactions.subscriber';
import { InventoryAdjustmentInventoryTransactionsSubscriber } from '../InventoryAdjutments/inventory/InventoryAdjustmentInventoryTransactionsSubscriber';
import { WarehouseTransferInventoryTransactionsSubscriber } from '../WarehousesTransfers/susbcribers/WarehouseTransferInventoryTransactionsSubscriber';
import { InventoryCostSubscriber } from './subscribers/InventoryCost.subscriber';

/**
 * Lists the `@OnEvent` listeners declared on the given class's methods.
 */
const listenersOf = (subscriber: { prototype: object }) =>
  Object.getOwnPropertyNames(subscriber.prototype).flatMap((method) => {
    const listeners =
      Reflect.getMetadata(
        EVENT_LISTENER_METADATA,
        subscriber.prototype[method],
      ) ?? [];
    return listeners.map(({ event, options }) => ({ method, event, options }));
  });

describe('inventory write subscribers', () => {
  it.each([
    BillWriteInventoryTransactionsSubscriber,
    SaleInvoiceWriteInventoryTransactionsSubscriber,
    CreditNoteInventoryTransactionsSubscriber,
    VendorCreditInventoryTransactionsSubscriber,
    SaleReceiptInventoryTransactionsSubscriber,
    LandedCostInventoryTransactionsSubscriber,
    InventoryAdjustmentInventoryTransactionsSubscriber,
    WarehouseTransferInventoryTransactionsSubscriber,
  ])(
    '%p lets every inventory write failure reach the emitter',
    (subscriber) => {
      const listeners = listenersOf(subscriber);

      expect(listeners.length).toBeGreaterThan(0);
      listeners.forEach((listener) =>
        expect(listener).toEqual(
          expect.objectContaining({ options: { suppressErrors: false } }),
        ),
      );
    },
  );

  it('lets an items quantity sync failure reach the emitter', () => {
    const quantitySync = listenersOf(InventoryCostSubscriber).filter(
      ({ method }) => method.startsWith('syncItemsQuantity'),
    );
    expect(quantitySync).toHaveLength(2);
    quantitySync.forEach((listener) =>
      expect(listener.options).toEqual({ suppressErrors: false }),
    );
  });

  it('rejects the emitting command when writing the stock fails', async () => {
    const billsInventory = {
      recordInventoryTransactions: jest.fn(async () => {
        throw new Error('stock write failed');
      }),
    };
    const moduleRef = await Test.createTestingModule({
      imports: [EventEmitterModule.forRoot()],
      providers: [
        BillWriteInventoryTransactionsSubscriber,
        { provide: BillInventoryTransactions, useValue: billsInventory },
      ],
    }).compile();
    await moduleRef.init();
    const emitter = moduleRef.get(EventEmitter2);

    // The unit of work awaits this, so a rejection rolls the bill back.
    await expect(
      emitter.emitAsync(events.bill.onCreated, {
        bill: { id: 1, openedAt: '2026-11-19' },
        trx: {},
      }),
    ).rejects.toThrow('stock write failed');

    await moduleRef.close();
  });
});
