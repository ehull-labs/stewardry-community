import { Test } from '@nestjs/testing';
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { events } from '@/common/events/events';
import { SaleReceiptInventoryTransactions } from './SaleReceiptInventoryTransactions';
import { SaleReceiptInventoryTransactionsSubscriber } from './SaleReceiptWriteInventoryTransactions';

const setup = async () => {
  const inventory = {
    recordInventoryTransactions: jest.fn(async () => undefined),
    revertInventoryTransactions: jest.fn(async () => undefined),
  };
  const moduleRef = await Test.createTestingModule({
    imports: [EventEmitterModule.forRoot()],
    providers: [
      SaleReceiptInventoryTransactionsSubscriber,
      { provide: SaleReceiptInventoryTransactions, useValue: inventory },
    ],
  }).compile();
  await moduleRef.init();

  return { moduleRef, inventory, emitter: moduleRef.get(EventEmitter2) };
};

describe('SaleReceiptInventoryTransactionsSubscriber', () => {
  const trx = {} as any;
  const entries = [{ itemId: 1, quantity: 2 }];

  it('writes the stock movements once a draft receipt is closed', async () => {
    const { moduleRef, inventory, emitter } = await setup();
    const saleReceipt = { id: 3, closedAt: '2026-11-19', entries };

    await emitter.emitAsync(events.saleReceipt.onClosed, {
      saleReceiptId: 3,
      saleReceipt,
      trx,
    });
    expect(inventory.recordInventoryTransactions).toHaveBeenCalledWith(
      saleReceipt,
      false,
      trx,
    );
    await moduleRef.close();
  });

  it('writes nothing when a draft receipt is created', async () => {
    const { moduleRef, inventory, emitter } = await setup();
    const saleReceipt = { id: 3, closedAt: null, entries };

    await emitter.emitAsync(events.saleReceipt.onCreated, { saleReceipt, trx });

    expect(inventory.recordInventoryTransactions).not.toHaveBeenCalled();
    await moduleRef.close();
  });
});
