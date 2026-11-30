import { GetPaymentBills } from './GetPaymentBills.service';

/**
 * #112: the bills a payment paid come from its entries' bill ids, so the
 * entries have to be loaded, and each entry's own id must not be used.
 */
describe('GetPaymentBills', () => {
  it('loads the payment entries and returns the bills they pay', async () => {
    const graphs: string[] = [];
    const paymentQuery: any = {
      findById: () => paymentQuery,
      withGraphFetched: (graph: string) => {
        graphs.push(graph);
        return paymentQuery;
      },
      throwIfNotFound: async () => ({
        id: 5,
        entries: graphs.includes('entries')
          ? [
              { id: 900, billId: 11 },
              { id: 901, billId: 12 },
            ]
          : undefined,
      }),
    };
    let billIds: number[] = [];
    const billQuery: any = {
      whereIn: async (_column: string, ids: number[]) => {
        billIds = ids;
        return ids.map((id) => ({ id }));
      },
    };
    const service = new GetPaymentBills(
      (() => ({ query: () => billQuery })) as any,
      (() => ({ query: () => paymentQuery })) as any,
    );

    await expect(service.getPaymentBills(5)).resolves.toEqual([
      { id: 11 },
      { id: 12 },
    ]);
    expect(graphs).toEqual(['entries']);
    expect(billIds).toEqual([11, 12]);
  });
});
