import '@/utils/moment-mysql';
import { events } from '@/common/events/events';
import { CloseSaleReceipt } from './CloseSaleReceipt.service';

/**
 * A fake Objection query builder: every call chains, and awaiting it yields
 * the stored row, with its entries only when the query fetched them.
 */
const fakeModel = (row: Record<string, unknown>, entries: unknown[]) => {
  const makeQuery = () => {
    let withEntries = false;
    let patch: Record<string, unknown> = {};
    const query: any = {};
    for (const method of ['findById', 'forUpdate', 'throwIfNotFound']) {
      query[method] = jest.fn(() => query);
    }
    query.withGraphFetched = jest.fn((relation: string) => {
      withEntries = relation === 'entries';
      return query;
    });
    query.patchAndFetchById = jest.fn((_id: number, values) => {
      patch = values;
      return query;
    });
    query.updateAndFetchById = query.patchAndFetchById;
    query.then = (resolve, reject) =>
      Promise.resolve({
        ...row,
        ...patch,
        ...(withEntries ? { entries } : {}),
      }).then(resolve, reject);
    return query;
  };
  return () => ({ query: jest.fn(() => makeQuery()) });
};

const uow = { withTransaction: (work: any) => work({}) };

describe('CloseSaleReceipt', () => {
  it('hands the closed receipt to subscribers with its entries', async () => {
    const entries = [{ itemId: 1, quantity: 2 }];
    const emitter = {
      emitAsync: jest.fn<Promise<unknown[]>, [string, any]>(async () => []),
    };
    const validators = { validateReceiptNotClosed: jest.fn() };
    const service = new CloseSaleReceipt(
      emitter as any,
      uow as any,
      validators as any,
      fakeModel({ id: 3, closedAt: null }, entries) as any,
    );
    await service.closeSaleReceipt(3);

    const closed = emitter.emitAsync.mock.calls.find(
      ([event]) => event === events.saleReceipt.onClosed,
    );
    expect(closed[1].saleReceipt.entries).toEqual(entries);
    expect(closed[1].saleReceipt.closedAt).toBeTruthy();
  });
});
