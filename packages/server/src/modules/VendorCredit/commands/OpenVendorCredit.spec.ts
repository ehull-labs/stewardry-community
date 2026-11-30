import { events } from '@/common/events/events';
import { OpenVendorCreditService } from './OpenVendorCredit.service';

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

describe('OpenVendorCreditService', () => {
  const open = async () => {
    const entries = [{ itemId: 1, quantity: 2 }];
    const emitter = {
      emitAsync: jest.fn<Promise<unknown[]>, [string, any]>(async () => []),
    };
    const service = new OpenVendorCreditService(
      emitter as any,
      uow as any,
      fakeModel({ id: 5, openedAt: null }, entries) as any,
    );
    await service.openVendorCredit(5);
    return { emitter, entries };
  };

  it('hands the opened vendor credit to subscribers with its entries', async () => {
    const { emitter, entries } = await open();
    const opened = emitter.emitAsync.mock.calls.find(
      ([event]) => event === events.vendorCredit.onOpened,
    );
    expect(opened[1].vendorCredit.entries).toEqual(entries);
  });

  it('emits its own opening event, not the credit note one', async () => {
    const { emitter } = await open();
    const emitted = emitter.emitAsync.mock.calls.map(([event]) => event);

    expect(emitted).toContain(events.vendorCredit.onOpening);
    expect(emitted).not.toContain(events.creditNote.onOpening);
  });
});
