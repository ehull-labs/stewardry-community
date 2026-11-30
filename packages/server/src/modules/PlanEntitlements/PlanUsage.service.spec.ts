import { PlanUsageService } from './PlanUsage.service';

/** A model proxy whose month query counts `n` rows. */
const counting = (n: number) => {
  const query = jest.fn(() => {
    const builder: any = {
      where: () => builder,
      whereIn: () => builder,
      whereNull: () => builder,
      count: () => ({ first: async () => ({ count: n }) }),
    };
    return builder;
  });
  return Object.assign(() => ({ query }), { query });
};

const make = (counts: {
  invoices?: number;
  receipts?: number;
  bills?: number;
  expenses?: number;
}) => {
  const invoices = counting(counts.invoices ?? 0);
  const receipts = counting(counts.receipts ?? 0);
  const bills = counting(counts.bills ?? 0);
  const expenses = counting(counts.expenses ?? 0);
  const service = new PlanUsageService(
    {} as any,
    {} as any,
    {} as any,
    invoices as any,
    bills as any,
    {} as any,
    {} as any,
    {} as any,
    receipts as any,
    expenses as any,
  );
  return { service, invoices, receipts, bills, expenses };
};

describe('PlanUsageService monthly counters', () => {
  it('counts sales receipts with invoices', async () => {
    const { service } = make({ invoices: 3, receipts: 2 });
    await expect(service.count('invoices_per_month')).resolves.toBe(5);
  });

  it('counts expenses with bills', async () => {
    const { service } = make({ bills: 4, expenses: 6 });
    await expect(service.count('bills_per_month')).resolves.toBe(10);
  });

  it('counts inside the given transaction', async () => {
    const trx = {} as any;
    const { service, invoices, receipts } = make({});
    await service.count('invoices_per_month', new Date(), trx);
    expect(invoices.query).toHaveBeenCalledWith(trx);
    expect(receipts.query).toHaveBeenCalledWith(trx);
  });
});
