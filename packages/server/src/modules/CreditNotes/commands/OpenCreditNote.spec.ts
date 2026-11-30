import { events } from '@/common/events/events';
import { OpenCreditNoteService } from './OpenCreditNote.service';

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

describe('OpenCreditNoteService', () => {
  it('hands the opened credit note to subscribers with its entries', async () => {
    const entries = [{ itemId: 1, quantity: 2 }];
    const emitter = {
      emitAsync: jest.fn<Promise<unknown[]>, [string, any]>(async () => []),
    };
    const service = new OpenCreditNoteService(
      emitter as any,
      uow as any,
      fakeModel({ id: 4, openedAt: null }, entries) as any,
    );
    await service.openCreditNote(4);

    const opened = emitter.emitAsync.mock.calls.find(
      ([event]) => event === events.creditNote.onOpened,
    );
    expect(opened[1].creditNote.entries).toEqual(entries);
  });
});
