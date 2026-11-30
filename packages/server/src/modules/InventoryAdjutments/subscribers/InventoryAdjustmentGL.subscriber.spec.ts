import { Test } from '@nestjs/testing';
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { InventoryAdjustmentsGLSubscriber } from './InventoryAdjustmentGL.subscriber';
import { InventoryAdjustmentsGLEntries } from '../commands/ledger/InventoryAdjustmentsGLEntries';
import { events } from '@/common/events/events';

describe('InventoryAdjustmentsGLSubscriber on publish', () => {
  const setup = async () => {
    const gl = {
      writeAdjustmentGLEntries: jest.fn().mockResolvedValue(undefined),
      revertAdjustmentGLEntries: jest.fn(),
    };
    const moduleRef = await Test.createTestingModule({
      imports: [EventEmitterModule.forRoot()],
      providers: [
        InventoryAdjustmentsGLSubscriber,
        { provide: InventoryAdjustmentsGLEntries, useValue: gl },
      ],
    }).compile();
    await moduleRef.init();
    return { emitter: moduleRef.get(EventEmitter2), gl, moduleRef };
  };

  it.each([
    ['increment', 1],
    ['decrement', 1],
  ])('writes a published %s adjustment once', async (type, times) => {
    const { emitter, gl, moduleRef } = await setup();

    await emitter.emitAsync(events.inventoryAdjustment.onPublished, {
      inventoryAdjustmentId: 9,
      inventoryAdjustment: { id: 9, type, isPublished: true },
      trx: {},
    });

    expect(gl.writeAdjustmentGLEntries).toHaveBeenCalledTimes(times);
    await moduleRef.close();
  });
});
