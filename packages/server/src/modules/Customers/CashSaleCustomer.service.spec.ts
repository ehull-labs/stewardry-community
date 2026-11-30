import { events } from '@/common/events/events';
import { ServiceError } from '@/modules/Items/ServiceError';
import {
  CASH_SALE_CUSTOMER_NAME,
  CashSaleCustomer,
  validateCustomerNotCashSale,
} from './CashSaleCustomer.service';
import { ERRORS } from './constants';

type Row = Record<string, any>;
type Trx = { id: string; snapshot: Row[] | null };

/**
 * A contacts table with a unique index on the Cash sale flag, behaving as
 * InnoDB does under repeatable read: a plain read sees the transaction's
 * snapshot, taken at its first read; a locking read sees the latest commits;
 * an insert that clashes with another transaction's uncommitted row waits for
 * it, then fails with a duplicate key error if it committed.
 */
const fakeContacts = () => {
  const committed: Row[] = [];
  const pending = new Map<string, Row[]>();
  const waiters = new Map<string, Array<() => void>>();
  let nextId = 1;

  const visible = (trx: Trx, latest: boolean) => {
    if (!latest && !trx.snapshot) {
      trx.snapshot = [...committed];
    }
    return [...(latest ? committed : trx.snapshot), ...pending.get(trx.id)];
  };
  const duplicateError = () =>
    Object.assign(new Error("Duplicate entry '1'"), {
      code: 'ER_DUP_ENTRY',
      errno: 1062,
    });

  const insert = async (trx: Trx, values: Row): Promise<Row> => {
    if (values.isCashSale) {
      for (const [owner, rows] of pending) {
        if (owner !== trx.id && rows.some((r) => r.isCashSale)) {
          // Waits for the transaction holding the clashing row to finish.
          await new Promise<void>((resolve) =>
            waiters.set(owner, [...(waiters.get(owner) ?? []), resolve]),
          );
        }
      }
      if (visible(trx, true).some((r) => r.isCashSale)) {
        throw duplicateError();
      }
    }
    const row = { id: nextId++, ...values };
    pending.get(trx.id).push(row);
    return row;
  };

  const model = () => ({
    query: (trx: Trx) => {
      let where: Row = {};
      let latest = false;
      const builder: any = {
        findOne: (w: Row) => {
          where = w;
          return builder;
        },
        forShare: () => {
          latest = true;
          return builder;
        },
        insertAndFetch: (values: Row) => insert(trx, values),
        then: (resolve, reject) =>
          Promise.resolve(
            visible(trx, latest).find((r) =>
              Object.entries(where).every(([k, v]) => r[k] === v),
            ),
          ).then(resolve, reject),
      };
      return builder;
    },
  });

  return {
    model,
    committed,
    begin: (id: string): Trx => {
      pending.set(id, []);
      return { id, snapshot: null };
    },
    commit: (trx: Trx) => {
      committed.push(...pending.get(trx.id));
      pending.delete(trx.id);
      (waiters.get(trx.id) ?? []).forEach((wake) => wake());
      waiters.delete(trx.id);
    },
  };
};

const makeService = (contacts = fakeContacts(), baseCurrency = 'GBP') => {
  const emitter = { emitAsync: jest.fn(async () => []) };
  const tenancyContext = {
    getTenant: jest.fn(async () => ({ metadata: { baseCurrency } })),
  };
  const service = new CashSaleCustomer(
    tenancyContext as any,
    emitter as any,
    contacts.model as any,
  );
  return { service, contacts, emitter };
};

describe('CashSaleCustomer', () => {
  it('makes the Cash sale customer on the first receipt, in the base currency', async () => {
    const { service, contacts, emitter } = makeService();
    const trx = contacts.begin('a');

    const customer = await service.findOrCreate(trx as any);
    contacts.commit(trx);

    expect(customer).toMatchObject({
      displayName: CASH_SALE_CUSTOMER_NAME,
      currencyCode: 'GBP',
      contactService: 'customer',
      isCashSale: true,
      active: true,
    });
    expect(contacts.committed).toHaveLength(1);
    expect(emitter.emitAsync).toHaveBeenCalledWith(
      events.customers.onCreated,
      expect.objectContaining({ customerId: customer.id, trx }),
    );
  });

  it('reuses it on every later receipt', async () => {
    const { service, contacts, emitter } = makeService();
    const first = contacts.begin('a');
    const made = await service.findOrCreate(first as any);
    contacts.commit(first);

    const second = contacts.begin('b');
    const reused = await service.findOrCreate(second as any);
    contacts.commit(second);

    expect(reused.id).toBe(made.id);
    expect(contacts.committed).toHaveLength(1);
    expect(emitter.emitAsync).toHaveBeenCalledTimes(1);
  });

  it('is made in whatever the base currency is', async () => {
    const { service, contacts } = makeService(fakeContacts(), 'EUR');
    const trx = contacts.begin('a');

    expect((await service.findOrCreate(trx as any)).currencyCode).toBe('EUR');
  });

  it('makes one customer when two first receipts are saved at once', async () => {
    const { service, contacts } = makeService();
    const a = contacts.begin('a');
    const b = contacts.begin('b');

    // Both find none and both insert; b's insert waits on a's row.
    const first = service.findOrCreate(a as any);
    const second = service.findOrCreate(b as any);
    const made = await first;
    contacts.commit(a);
    const reused = await second;
    contacts.commit(b);

    expect(reused.id).toBe(made.id);
    expect(contacts.committed).toHaveLength(1);
  });

  it('passes on errors other than a duplicate', async () => {
    const contacts = fakeContacts();
    const { service } = makeService({
      ...contacts,
      model: () => ({
        query: () => {
          const builder: any = {
            findOne: () => builder,
            insertAndFetch: async () => {
              throw new Error('connection lost');
            },
            then: (resolve) => resolve(undefined),
          };
          return builder;
        },
      }),
    } as any);

    await expect(service.findOrCreate({} as any)).rejects.toThrow(
      'connection lost',
    );
  });
});

describe('validateCustomerNotCashSale', () => {
  it('rejects the Cash sale customer', () => {
    expect.assertions(2);
    expect(() => validateCustomerNotCashSale({ isCashSale: true })).toThrow(
      ServiceError,
    );
    try {
      validateCustomerNotCashSale({ isCashSale: 1 });
    } catch (error) {
      expect(error.errorType).toBe(ERRORS.CASH_SALE_CUSTOMER_RECEIPTS_ONLY);
    }
  });

  it('lets every other customer through', () => {
    expect(() =>
      validateCustomerNotCashSale({ isCashSale: null }),
    ).not.toThrow();
    expect(() => validateCustomerNotCashSale({})).not.toThrow();
  });
});
