import { Test } from '@nestjs/testing';
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { InventoryAdjustmentInventoryTransactionsSubscriber } from './InventoryAdjustmentInventoryTransactionsSubscriber';
import { InventoryAdjustmentInventoryTransactions } from './InventoryAdjustmentInventoryTransactions';
import { events } from '@/common/events/events';

describe('InventoryAdjustmentInventoryTransactionsSubscriber', () => {
  const setup = async () => {
    const stock = {
      writeInventoryTransactions: jest.fn().mockResolvedValue(undefined),
      revertInventoryTransactions: jest.fn().mockResolvedValue(undefined),
    };
    const moduleRef = await Test.createTestingModule({
      imports: [EventEmitterModule.forRoot()],
      providers: [
        InventoryAdjustmentInventoryTransactionsSubscriber,
        { provide: InventoryAdjustmentInventoryTransactions, useValue: stock },
      ],
    }).compile();
    await moduleRef.init();
    return { emitter: moduleRef.get(EventEmitter2), stock, moduleRef };
  };

  const adjustment = (isPublished: boolean) => ({
    id: 9,
    type: 'increment',
    isPublished,
    entries: [{ itemId: 1, quantity: 5, cost: 2 }],
  });
  const trx = {};

  it('writes stock movements once when a draft adjustment is published', async () => {
    const { emitter, stock, moduleRef } = await setup();

    await emitter.emitAsync(events.inventoryAdjustment.onPublished, {
      inventoryAdjustmentId: 9,
      inventoryAdjustment: adjustment(true),
      oldInventoryAdjustment: adjustment(false),
      trx,
    });

    expect(stock.writeInventoryTransactions).toHaveBeenCalledTimes(1);
    expect(stock.writeInventoryTransactions).toHaveBeenCalledWith(
      expect.objectContaining({ id: 9 }),
      false,
      trx,
    );
    await moduleRef.close();
  });

  it('writes stock movements once for a quick adjustment created as published', async () => {
    const { emitter, stock, moduleRef } = await setup();

    await emitter.emitAsync(events.inventoryAdjustment.onQuickCreated, {
      inventoryAdjustmentId: 9,
      inventoryAdjustment: adjustment(true),
      trx,
    });

    expect(stock.writeInventoryTransactions).toHaveBeenCalledTimes(1);
    await moduleRef.close();
  });

  it('moves no stock for a quick adjustment saved as a draft, until it is published', async () => {
    const { emitter, stock, moduleRef } = await setup();

    await emitter.emitAsync(events.inventoryAdjustment.onQuickCreated, {
      inventoryAdjustmentId: 9,
      inventoryAdjustment: adjustment(false),
      trx,
    });
    expect(stock.writeInventoryTransactions).not.toHaveBeenCalled();

    await emitter.emitAsync(events.inventoryAdjustment.onPublished, {
      inventoryAdjustmentId: 9,
      inventoryAdjustment: adjustment(true),
      oldInventoryAdjustment: adjustment(false),
      trx,
    });
    expect(stock.writeInventoryTransactions).toHaveBeenCalledTimes(1);
    await moduleRef.close();
  });

  it.each([
    [true, 1],
    [false, 0],
  ])(
    'reverts stock movements on delete when published is %p',
    async (isPublished, times) => {
      const { emitter, stock, moduleRef } = await setup();

      await emitter.emitAsync(events.inventoryAdjustment.onDeleted, {
        inventoryAdjustmentId: 9,
        oldInventoryAdjustment: adjustment(isPublished),
        trx,
      });

      expect(stock.revertInventoryTransactions).toHaveBeenCalledTimes(times);
      if (times) {
        expect(stock.revertInventoryTransactions).toHaveBeenCalledWith(9, trx);
      }
      await moduleRef.close();
    },
  );
});
