import * as request from 'supertest';
import * as moment from 'moment';
import { faker } from '@faker-js/faker';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';
import { accountIdByCode } from './_utils/accounts';

/*
 * Payment terms (#114): a new invoice takes its customer's terms, then the
 * organisation's, and its due date from them. A due date the terms would not
 * give makes them Custom.
 */
let itemId: number;

const api = () => request(app.getHttpServer());
const authed = (req: request.Test) =>
  req
    .set('organization-id', orgainzationId)
    .set('Authorization', AuthorizationHeader);

// Invoice dates come back as the instant of local midnight.
const day = (value: string) => moment(value).format('YYYY-MM-DD');

const createCustomer = async (extra: Record<string, unknown> = {}) => {
  const res = await authed(api().post('/customers'))
    .send({
      displayName: `Customer ${faker.string.alphanumeric(8)}`,
      customerType: 'business',
      currencyCode: 'GBP',
      ...extra,
    })
    .expect(201);
  return res.body.id as number;
};

const createInvoice = async (
  customerId: number,
  extra: Record<string, unknown> = {},
) => {
  const res = await authed(api().post('/sale-invoices'))
    .send({
      customerId,
      invoiceDate: '2026-11-22',
      invoiceNo: faker.string.uuid(),
      delivered: false,
      entries: [{ index: 1, itemId, quantity: 1, rate: 100 }],
      ...extra,
    })
    .expect(201);
  const invoice = await authed(api().get(`/sale-invoices/${res.body.id}`));
  return invoice.body;
};

const setOrganisationTerms = (value: number | string) =>
  authed(api().put('/settings'))
    .send({
      options: [{ group: 'sales_invoices', key: 'payment_terms_days', value }],
    })
    .expect(200);

describe('Payment terms (e2e)', () => {
  beforeAll(async () => {
    const item = await authed(api().post('/items'))
      .send({
        type: 'service',
        name: `Service ${Date.now()}-${faker.string.alphanumeric(4)}`,
        sellable: true,
        sellAccountId: await accountIdByCode('50002'),
        sellPrice: 100,
      })
      .expect(201);
    itemId = item.body.id;

    await setOrganisationTerms(30);
  });

  it("gives a new invoice the organisation's terms", async () => {
    const customerId = await createCustomer();
    const invoice = await createInvoice(customerId);

    expect(invoice.payment_terms_days).toBe(30);
    expect(day(invoice.due_date)).toBe('2026-12-22');
    expect(invoice.payment_terms_formatted).toBe('Due within 30 days');
  });

  it("takes the customer's terms over the organisation's", async () => {
    const customerId = await createCustomer({ paymentTermsDays: 7 });
    const customer = await authed(api().get(`/customers/${customerId}`));
    expect(customer.body.payment_terms_days).toBe(7);

    const invoice = await createInvoice(customerId);
    expect(invoice.payment_terms_days).toBe(7);
    expect(day(invoice.due_date)).toBe('2026-11-29');
  });

  it("keeps a customer's on receipt over the organisation's", async () => {
    const customerId = await createCustomer({ paymentTermsDays: 0 });
    const invoice = await createInvoice(customerId);

    expect(invoice.payment_terms_days).toBe(0);
    expect(day(invoice.due_date)).toBe('2026-11-22');
    expect(invoice.payment_terms_formatted).toBe('Due on receipt');
  });

  it('makes the terms Custom when the due date was changed by hand', async () => {
    const customerId = await createCustomer({ paymentTermsDays: 14 });
    const invoice = await createInvoice(customerId, {
      paymentTermsDays: 14,
      dueDate: '2026-12-10',
    });

    expect(invoice.payment_terms_days).toBeNull();
    expect(day(invoice.due_date)).toBe('2026-12-10');
    expect(invoice.payment_terms_formatted).toBe('');
  });

  it('moves the due date with the invoice date on edit', async () => {
    const customerId = await createCustomer({ paymentTermsDays: 14 });
    const invoice = await createInvoice(customerId);

    await authed(api().put(`/sale-invoices/${invoice.id}`))
      .send({
        customerId,
        invoiceDate: '2026-12-01',
        invoiceNo: invoice.invoice_no,
        entries: [{ index: 1, itemId, quantity: 1, rate: 100 }],
      })
      .expect(200);
    const edited = await authed(api().get(`/sale-invoices/${invoice.id}`));

    expect(edited.body.payment_terms_days).toBe(14);
    expect(day(edited.body.due_date)).toBe('2026-12-15');
  });

  it('lets an edited customer follow the organisation again', async () => {
    const customerId = await createCustomer({ paymentTermsDays: 7 });
    const customer = await authed(api().get(`/customers/${customerId}`));

    await authed(api().put(`/customers/${customerId}`))
      .send({
        customerType: 'business',
        displayName: customer.body.display_name,
        paymentTermsDays: null,
      })
      .expect(200);
    const invoice = await createInvoice(customerId);

    expect(invoice.payment_terms_days).toBe(30);
  });

  it('asks for a due date when there are no terms to give one', async () => {
    await setOrganisationTerms('');
    const customerId = await createCustomer();

    const res = await authed(api().post('/sale-invoices'))
      .send({
        customerId,
        invoiceDate: '2026-11-22',
        invoiceNo: faker.string.uuid(),
        entries: [{ index: 1, itemId, quantity: 1, rate: 100 }],
      })
      .expect(400);
    expect(JSON.stringify(res.body)).toContain(
      'SALE_INVOICE_DUE_DATE_REQUIRED',
    );
  });
});
