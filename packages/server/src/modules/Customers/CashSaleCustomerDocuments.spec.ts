import { CreateSaleInvoice } from '@/modules/SaleInvoices/commands/CreateSaleInvoice.service';
import { CreateSaleEstimate } from '@/modules/SaleEstimates/commands/CreateSaleEstimate.service';
import { CreateCreditNoteService } from '@/modules/CreditNotes/commands/CreateCreditNote.service';
import { CreatePaymentReceivedService } from '@/modules/PaymentReceived/commands/CreatePaymentReceived.serivce';
import { ERRORS } from './constants';

/** A dependency that answers every call and records nothing of note. */
const anyDep = () =>
  new Proxy({}, { get: () => jest.fn(async () => undefined) }) as any;

/** A customer model whose every lookup finds the given customer. */
const customerModel = (customer: unknown) => () => ({
  query: () => {
    const query: any = {};
    for (const m of ['findById', 'modify', 'throwIfNotFound', 'where']) {
      query[m] = () => query;
    }
    query.then = (resolve, reject) =>
      Promise.resolve(customer).then(resolve, reject);
    return query;
  },
});

const cashSale = customerModel({ id: 90, isCashSale: true });
const uow = { withTransaction: (work: any) => work({}) } as any;
const dto = { customerId: 90, entries: [] } as any;

/**
 * An invoice, quote, credit note or payment is always to someone: none of
 * them may name the Cash sale customer.
 */
describe('documents other than receipts', () => {
  const rejected = expect.objectContaining({
    errorType: ERRORS.CASH_SALE_CUSTOMER_RECEIPTS_ONLY,
  });

  it('rejects the Cash sale customer on an invoice', async () => {
    const service = new CreateSaleInvoice(
      anyDep(),
      anyDep(),
      anyDep(),
      anyDep(),
      anyDep(),
      uow,
      anyDep(),
      anyDep(),
      cashSale as any,
    );
    await expect(service.createSaleInvoice(dto)).rejects.toEqual(rejected);
  });

  it('rejects it on a quote', async () => {
    const service = new CreateSaleEstimate(
      anyDep(),
      cashSale as any,
      anyDep(),
      anyDep(),
      uow,
      anyDep(),
      anyDep(),
    );
    await expect(service.createEstimate(dto)).rejects.toEqual(rejected);
  });

  it('rejects it on a credit note', async () => {
    const service = new CreateCreditNoteService(
      uow,
      anyDep(),
      anyDep(),
      anyDep(),
      anyDep(),
      cashSale as any,
    );
    await expect(service.creditCreditNote(dto)).rejects.toEqual(rejected);
  });

  it('rejects it on a payment received', async () => {
    const service = new CreatePaymentReceivedService(
      anyDep(),
      anyDep(),
      uow,
      anyDep(),
      anyDep(),
      anyDep(),
      cashSale as any,
    );
    await expect(service.validate(dto, 'GBP', {} as any)).rejects.toEqual(
      rejected,
    );
  });
});
