import { PlanLimitsSubscriber } from './PlanLimits.subscriber';

const make = () => {
  const planLimits = {
    assertCanCreate: jest.fn(async () => undefined),
    assertContactCurrencyAllowed: jest.fn(async () => undefined),
    assertNewDocumentTags: jest.fn(async () => undefined),
    assertFeature: jest.fn(async () => undefined),
    assertCurrencyAllowed: jest.fn(async () => undefined),
  };
  return {
    planLimits,
    subscriber: new PlanLimitsSubscriber(planLimits as any),
  };
};

describe('PlanLimitsSubscriber', () => {
  it("checks a new invoice's customer currency, tags and the monthly limit", async () => {
    const { planLimits, subscriber } = make();
    const trx = {} as any;
    const saleInvoiceDTO = { customerId: 5, branchId: 1 };

    await subscriber.onInvoiceCreating({ saleInvoiceDTO, trx });

    expect(planLimits.assertContactCurrencyAllowed).toHaveBeenCalledWith(
      5,
      trx,
    );
    expect(planLimits.assertNewDocumentTags).toHaveBeenCalledWith(
      saleInvoiceDTO,
    );
    expect(planLimits.assertCanCreate).toHaveBeenCalledWith(
      'invoices_per_month',
      trx,
    );
  });

  it("checks a new bill's vendor currency", async () => {
    const { planLimits, subscriber } = make();
    await subscriber.onBillCreating({ billDTO: { vendorId: 9 } });
    expect(planLimits.assertContactCurrencyAllowed).toHaveBeenCalledWith(
      9,
      undefined,
    );
  });

  it('refuses a warehouse transfer without warehouses', async () => {
    const { planLimits, subscriber } = make();
    await subscriber.onWarehouseTransferCreating();
    expect(planLimits.assertFeature).toHaveBeenCalledWith('warehouses');
  });

  it('counts a new sales receipt against the invoice limit', async () => {
    const { planLimits, subscriber } = make();
    const trx = {} as any;
    await subscriber.onReceiptCreating({
      saleReceiptDTO: { customerId: 5 },
      trx,
    });
    expect(planLimits.assertCanCreate).toHaveBeenCalledWith(
      'invoices_per_month',
      trx,
    );
  });

  it('counts a new expense against the bill limit', async () => {
    const { planLimits, subscriber } = make();
    const trx = {} as any;
    await subscriber.onExpenseCreating({ expenseDTO: {}, trx });
    expect(planLimits.assertCanCreate).toHaveBeenCalledWith(
      'bills_per_month',
      trx,
    );
  });
});
