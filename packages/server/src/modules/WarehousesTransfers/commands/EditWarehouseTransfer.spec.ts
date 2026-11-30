import { EditWarehouseTransfer } from './EditWarehouseTransfer';

/**
 * #110: the edit DTO carries `transferInitiated` / `transferDelivered`,
 * which are not columns; they must not reach the graph upsert.
 */
describe('EditWarehouseTransfer', () => {
  it('drops the transfer flags before saving the edit', async () => {
    let upserted: Record<string, unknown> | undefined;
    const query: any = {
      findById: () => query,
      throwIfNotFound: async () => ({ id: 3 }),
      upsertGraphAndFetch: async (graph: Record<string, unknown>) => {
        upserted = graph;
        return graph;
      },
    };
    const service = new EditWarehouseTransfer(
      { withTransaction: (work: (trx: unknown) => unknown) => work({}) } as any,
      { emitAsync: async () => [] } as any,
      {
        validateWarehouseFromToNotSame: () => undefined,
        getFromWarehouseOrThrow: async () => ({ id: 1 }),
        getToWarehouseOrThrow: async () => ({ id: 2 }),
        validateItemsShouldBeInventory: () => undefined,
      } as any,
      { validateItemsIdsExistance: async () => [] } as any,
      (() => ({ query: () => query })) as any,
    );

    await service.editWarehouseTransfer(3, {
      date: '2026-11-20',
      fromWarehouseId: 1,
      toWarehouseId: 2,
      transactionNumber: 'WT-1',
      transferInitiated: false,
      transferDelivered: false,
      entries: [{ index: 1, itemId: 7, quantity: 2 }],
    } as any);

    expect(upserted).toMatchObject({ id: 3, fromWarehouseId: 1 });
    expect(upserted).not.toHaveProperty('transferInitiated');
    expect(upserted).not.toHaveProperty('transferDelivered');
  });
});
