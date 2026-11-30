import '@/utils/moment-mysql';
import { events } from '@/common/events/events';
import { DeliverSaleInvoice } from './DeliverSaleInvoice.service';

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

describe('DeliverSaleInvoice', () => {
  it('hands the delivered invoice to subscribers with its entries', async () => {
    const entries = [{ itemId: 1, quantity: 2 }];
    const emitter = {
      emitAsync: jest.fn<Promise<unknown[]>, [string, any]>(async () => []),
    };
    const service = new DeliverSaleInvoice(
      emitter as any,
      uow as any,
      {} as any,
      fakeModel({ id: 7, deliveredAt: null }, entries) as any,
    );
    await service.deliverSaleInvoice(7);

    const delivered = emitter.emitAsync.mock.calls.find(
      ([event]) => event === events.saleInvoice.onDelivered,
    );
    expect(delivered[1].saleInvoice.entries).toEqual(entries);
    expect(delivered[1].saleInvoice.deliveredAt).toBeTruthy();
  });
});
