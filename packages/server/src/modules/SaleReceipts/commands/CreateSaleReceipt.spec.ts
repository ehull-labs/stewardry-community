import { events } from '@/common/events/events';
import { CreateSaleReceipt } from './CreateSaleReceipt.service';
import { EditSaleReceipt } from './EditSaleReceipt.service';

const cashSale = { id: 90, currencyCode: 'GBP', isCashSale: true };
const named = { id: 7, currencyCode: 'GBP' };
const trx = { name: 'receipt-trx' };

/** A model whose queries chain and resolve to the given row. */
const fakeModel = (row: unknown) => {
  const query: any = {};
  for (const method of [
    'findById',
    'withGraphFetched',
    'throwIfNotFound',
    'upsertGraph',
    'upsertGraphAndFetch',
  ]) {
    query[method] = jest.fn(() => query);
  }
  query.then = (resolve, reject) => Promise.resolve(row).then(resolve, reject);
  const model = jest.fn(() => ({ query: jest.fn(() => query) }));
  return { model, query };
};

const makeDeps = () => {
  const itemsEntries = {
    validateItemsIdsExistance: jest.fn(),
    validateNonSellableEntriesItems: jest.fn(),
    validateFreeTextEntries: jest.fn(),
  };
  const emitter = {
    emitAsync: jest.fn<Promise<unknown[]>, [string, any]>(async () => []),
  };
  const uow = { withTransaction: jest.fn((work: any) => work(trx)) };
  const transformer = {
    transformDTOToModel: jest.fn(async (dto) => ({
      customerId: dto.customerId,
    })),
  };
  const validators = {
    validateReceiptDepositAccountExistence: jest.fn(),
    validateReceiptNumberUnique: jest.fn(),
  };
  const cashSaleCustomer = { findOrCreate: jest.fn(async () => cashSale) };
  return {
    itemsEntries,
    emitter,
    uow,
    transformer,
    validators,
    cashSaleCustomer,
  };
};

const dto = (extra: Record<string, unknown> = {}) =>
  ({
    depositAccountId: 1000,
    receiptDate: '2026-11-23',
    closed: false,
    entries: [{ index: 1, itemId: 1, quantity: 1, rate: 10 }],
    ...extra,
  }) as any;

const createService = (deps = makeDeps(), customer: unknown = named) => {
  const receipts = fakeModel({ id: 1 });
  const customers = fakeModel(customer);
  const service = new CreateSaleReceipt(
    deps.itemsEntries as any,
    deps.emitter as any,
    deps.uow as any,
    deps.transformer as any,
    deps.validators as any,
    receipts.model as any,
    customers.model as any,
    deps.cashSaleCustomer as any,
  );
  return { service, deps, customers };
};

describe('CreateSaleReceipt', () => {
  it('gives a receipt without a customer to the Cash sale customer, in its transaction', async () => {
    const { service, deps, customers } = createService();

    await service.createSaleReceipt(dto());

    expect(customers.model).not.toHaveBeenCalled();
    expect(deps.cashSaleCustomer.findOrCreate).toHaveBeenCalledWith(trx);
    expect(deps.transformer.transformDTOToModel).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: cashSale.id }),
      cashSale,
    );
    const creating = deps.emitter.emitAsync.mock.calls.find(
      ([event]) => event === events.saleReceipt.onCreating,
    );
    expect(creating[1].saleReceiptDTO.customerId).toBe(cashSale.id);
  });

  it('keeps the customer a receipt names', async () => {
    const { service, deps } = createService();

    await service.createSaleReceipt(dto({ customerId: named.id }));

    expect(deps.cashSaleCustomer.findOrCreate).not.toHaveBeenCalled();
    expect(deps.transformer.transformDTOToModel).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: named.id }),
      named,
    );
  });
});

describe('EditSaleReceipt', () => {
  const editService = (deps = makeDeps()) => {
    const receipts = fakeModel({ id: 1, entries: [] });
    const customers = fakeModel(named);
    const service = new EditSaleReceipt(
      deps.itemsEntries as any,
      deps.emitter as any,
      deps.uow as any,
      deps.validators as any,
      deps.transformer as any,
      receipts.model as any,
      customers.model as any,
      deps.cashSaleCustomer as any,
    );
    return { service, deps };
  };

  it('moves a receipt whose customer is cleared to the Cash sale customer', async () => {
    const { service, deps } = editService();

    await service.editSaleReceipt(1, dto());

    expect(deps.cashSaleCustomer.findOrCreate).toHaveBeenCalledWith(trx);
    expect(deps.transformer.transformDTOToModel).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: cashSale.id }),
      cashSale,
      expect.objectContaining({ id: 1 }),
    );
  });
});
