import { SaleInvoicePaymentTerms } from './SaleInvoicePaymentTerms.service';
import { Customer } from '@/modules/Customers/models/Customer';
import { SaleInvoice } from '../models/SaleInvoice';
import { ServiceError } from '@/modules/Items/ServiceError';
import { ERRORS } from '../constants';

const withOrganisationDefault = (value: unknown) =>
  new SaleInvoicePaymentTerms((() => ({ get: () => value })) as never);

const customer = (paymentTermsDays: number | null) =>
  ({ paymentTermsDays }) as Customer;

describe('SaleInvoicePaymentTerms', () => {
  it("gives a new invoice the customer's terms over the organisation's", async () => {
    const terms = await withOrganisationDefault(30).invoiceTerms(customer(7), {
      invoiceDate: '2026-11-22',
    });
    expect(terms).toEqual({ dueDate: '2026-11-29', paymentTermsDays: 7 });
  });

  it("gives a new invoice the organisation's terms when the customer has none", async () => {
    const terms = await withOrganisationDefault(30).invoiceTerms(
      customer(null),
      { invoiceDate: '2026-11-22' },
    );
    expect(terms).toEqual({ dueDate: '2026-12-22', paymentTermsDays: 30 });
  });

  it('keeps terms sent with the invoice, Custom included', async () => {
    const service = withOrganisationDefault(30);

    await expect(
      service.invoiceTerms(customer(7), {
        invoiceDate: '2026-11-22',
        paymentTermsDays: 0,
      }),
    ).resolves.toEqual({ dueDate: '2026-11-22', paymentTermsDays: 0 });

    await expect(
      service.invoiceTerms(customer(7), {
        invoiceDate: '2026-11-22',
        dueDate: '2026-12-10',
        paymentTermsDays: null,
      }),
    ).resolves.toEqual({ dueDate: '2026-12-10', paymentTermsDays: null });
  });

  it('makes the terms Custom when a different due date is sent', async () => {
    const terms = await withOrganisationDefault(NaN).invoiceTerms(
      customer(14),
      { invoiceDate: '2026-11-22', dueDate: '2026-12-01' },
    );
    expect(terms).toEqual({ dueDate: '2026-12-01', paymentTermsDays: null });
  });

  it('keeps an edited invoice its own terms, moving the due date with its date', async () => {
    const old = { paymentTermsDays: 14, dueDate: '2026-11-15' } as never;
    const terms = await withOrganisationDefault(30).invoiceTerms(
      customer(7),
      { invoiceDate: '2026-12-01' },
      old as SaleInvoice,
    );
    expect(terms).toEqual({ dueDate: '2026-12-15', paymentTermsDays: 14 });
  });

  it('keeps an edited Custom invoice its due date when none is sent', async () => {
    const old = { paymentTermsDays: null, dueDate: '2026-12-24' } as never;
    const terms = await withOrganisationDefault(30).invoiceTerms(
      customer(7),
      { invoiceDate: '2026-12-01' },
      old as SaleInvoice,
    );
    expect(terms).toEqual({ dueDate: '2026-12-24', paymentTermsDays: null });
  });

  it('refuses a new invoice with neither terms nor a due date', async () => {
    const error = await withOrganisationDefault(NaN)
      .invoiceTerms(customer(null), { invoiceDate: '2026-11-22' })
      .catch((e) => e);
    expect(error).toBeInstanceOf(ServiceError);
    expect(error.errorType).toBe(ERRORS.SALE_INVOICE_DUE_DATE_REQUIRED);
  });
});
