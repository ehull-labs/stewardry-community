import { events } from '@/common/events/events';
import { InventoryTransactionsService } from './InventoryTransactions.service';

/**
 * A fake inventory transactions table that records the order of queries.
 */
const setup = () => {
  const log: string[] = [];
  let rows: Array<Record<string, unknown>> = [
    { transactionId: 7, transactionType: 'SaleInvoice', itemId: 1 },
    { transactionId: 7, transactionType: 'SaleInvoice', itemId: 2 },
  ];
  const query = () => {
    const builder: any = {
      where: jest.fn(() => builder),
      delete: jest.fn(async () => {
        log.push('delete');
        rows = [];
      }),
      insertGraph: jest.fn(async (row) => {
        log.push(`insert ${row.itemId}`);
        rows.push(row);
        return row;
      }),
      then: (resolve, reject) =>
        Promise.resolve([...rows]).then(resolve, reject),
    };
    return builder;
  };
  const emitter = {
    emitAsync: jest.fn<Promise<unknown[]>, [string, unknown]>(async () => []),
  };
  const service = new InventoryTransactionsService(
    emitter as any,
    (() => ({ query })) as any,
    (() => ({ query })) as any,
  );
  return { service, emitter, log };
};

describe('InventoryTransactionsService.recordInventoryTransactions', () => {
  const lines = [
    { transactionId: 7, transactionType: 'SaleInvoice', itemId: 1 },
    { transactionId: 7, transactionType: 'SaleInvoice', itemId: 2 },
    { transactionId: 7, transactionType: 'SaleInvoice', itemId: 3 },
  ];

  it('deletes the old movements once per document before inserting', async () => {
    const { service, emitter, log } = setup();

    await service.recordInventoryTransactions(lines as any, true, {} as any);

    expect(log).toEqual(['delete', 'insert 1', 'insert 2', 'insert 3']);
    // Reverting the items quantity once, not once per line.
    const deleted = emitter.emitAsync.mock.calls.filter(
      ([event]) => event === events.inventory.onInventoryTransactionsDeleted,
    );
    expect(deleted).toHaveLength(1);
    expect((deleted[0][1] as any).oldInventoryTransactions).toHaveLength(2);
  });

  it('deletes nothing when not overriding', async () => {
    const { service, log } = setup();

    await service.recordInventoryTransactions(lines as any, false, {} as any);

    expect(log).toEqual(['insert 1', 'insert 2', 'insert 3']);
  });
});
