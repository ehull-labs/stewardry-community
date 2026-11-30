import { Test } from '@nestjs/testing';
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { events } from '@/common/events/events';
import { InvoiceInventoryTransactions } from '../commands/inventory/InvoiceInventoryTransactions';
import { SaleInvoiceWriteInventoryTransactionsSubscriber } from './InvoiceWriteInventoryTransactions';

const setup = async () => {
  const inventory = {
    recordInventoryTranscactions: jest.fn(async () => undefined),
    revertInventoryTransactions: jest.fn(async () => undefined),
  };
  const moduleRef = await Test.createTestingModule({
    imports: [EventEmitterModule.forRoot()],
    providers: [
      SaleInvoiceWriteInventoryTransactionsSubscriber,
      { provide: InvoiceInventoryTransactions, useValue: inventory },
    ],
  }).compile();
  await moduleRef.init();

  return { moduleRef, inventory, emitter: moduleRef.get(EventEmitter2) };
};

describe('SaleInvoiceWriteInventoryTransactionsSubscriber', () => {
  const trx = {} as any;
  const entries = [{ itemId: 1, quantity: 2 }];

  it('writes the stock movements once a draft invoice is delivered', async () => {
    const { moduleRef, inventory, emitter } = await setup();
    const saleInvoice = { id: 7, deliveredAt: '2026-11-19', entries };

    await emitter.emitAsync(events.saleInvoice.onDelivered, {
      saleInvoiceId: 7,
      saleInvoice,
      trx,
    });
    // Overrides any movements an earlier draft edit may have written.
    expect(inventory.recordInventoryTranscactions).toHaveBeenCalledWith(
      saleInvoice,
      true,
      trx,
    );
    await moduleRef.close();
  });

  it('writes the stock movements of an invoice created as delivered', async () => {
    const { moduleRef, inventory, emitter } = await setup();
    const saleInvoice = { id: 7, deliveredAt: '2026-11-19', entries };

    await emitter.emitAsync(events.saleInvoice.onCreated, { saleInvoice, trx });

    expect(inventory.recordInventoryTranscactions).toHaveBeenCalledTimes(1);
    await moduleRef.close();
  });

  it('writes nothing when a draft invoice is created or edited', async () => {
    const { moduleRef, inventory, emitter } = await setup();
    const saleInvoice = { id: 7, deliveredAt: null, entries };

    await emitter.emitAsync(events.saleInvoice.onCreated, { saleInvoice, trx });
    await emitter.emitAsync(events.saleInvoice.onEdited, {
      saleInvoice,
      oldSaleInvoice: saleInvoice,
      trx,
    });
    expect(inventory.recordInventoryTranscactions).not.toHaveBeenCalled();
    await moduleRef.close();
  });

  it('rewrites the stock movements when a delivered invoice is edited', async () => {
    const { moduleRef, inventory, emitter } = await setup();
    const saleInvoice = { id: 7, deliveredAt: '2026-11-19', entries };

    await emitter.emitAsync(events.saleInvoice.onEdited, {
      saleInvoice,
      oldSaleInvoice: saleInvoice,
      trx,
    });
    expect(inventory.recordInventoryTranscactions).toHaveBeenCalledWith(
      saleInvoice,
      true,
      trx,
    );
    await moduleRef.close();
  });
});
