import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';
import { accountIdByCode } from './_utils/accounts';
import { expectLeg, fetchLegs } from './_utils/gl';
import {
  defaultIncomeAccountId,
  freeTextLine,
  inventoryTransactionsOf,
  storedLinesOf,
} from './_utils/free-text-lines';
import {
  inTenantDatabase,
  rerunTenantMigration,
} from './_utils/tenant-migrations';

let customerId;
let itemId;

const requestSaleInvoiceBody = () => ({
  customerId: customerId,
  invoiceDate: '2023-01-01',
  dueDate: '2023-02-01',
  invoiceNo: faker.string.uuid(),
  referenceNo: 'REF-000201',
  delivered: true,
  discountType: 'percentage',
  discount: 10,
  // branchId: 1,
  // warehouseId: 1,
  entries: [
    {
      index: 1,
      itemId: itemId,
      quantity: 2,
      rate: 1000,
      description: 'Item description...',
    },
  ],
});

describe('Sale Invoices (e2e)', () => {
  beforeAll(async () => {
    const customer = await request(app.getHttpServer())
      .post('/customers')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({
        displayName: 'Test Customer',
        customerType: 'business',
        currencyCode: 'GBP',
      });

    customerId = customer.body.id;

    const item = await request(app.getHttpServer())
      .post('/items')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({
        type: 'service',
        name: `${faker.commerce.productName()} ${Date.now()}-${faker.string.alphanumeric({ length: 4 })}`,
        sellable: true,
        purchasable: true,
        sellAccountId: await accountIdByCode('50002'),
        costAccountId: await accountIdByCode('40002'),
        costPrice: 100,
        sellPrice: 100,
      });
    itemId = item.body.id;
  });

  it('/sale-invoices (POST)', () => {
    return request(app.getHttpServer())
      .post('/sale-invoices')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(requestSaleInvoiceBody())
      .expect(201);
  });

  // #118: the Cash sale customer is for receipts only.
  it('/sale-invoices (POST) refuses the Cash sale customer', async () => {
    const receipt = await request(app.getHttpServer())
      .post('/sale-receipts')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({
        depositAccountId: await accountIdByCode('10001'),
        receiptDate: '2023-01-01',
        entries: [{ index: 1, itemId, quantity: 1, rate: 100 }],
      })
      .expect(201);
    const [cashSale] = await inTenantDatabase(orgainzationId, (knex) =>
      knex('sales_receipts').where({ id: receipt.body.id }),
    );

    const res = await request(app.getHttpServer())
      .post('/sale-invoices')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({ ...requestSaleInvoiceBody(), customerId: cashSale.customerId })
      .expect(400);

    expect(res.body.errors.map((e) => e.type)).toContain(
      'CASH_SALE_CUSTOMER_RECEIPTS_ONLY',
    );
  });

  it('/sale-invoices/:id (DELETE)', async () => {
    const response = await request(app.getHttpServer())
      .post('/sale-invoices')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(requestSaleInvoiceBody());

    return request(app.getHttpServer())
      .delete(`/sale-invoices/${response.body.id}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/sale-invoices/:id (PUT)', async () => {
    const response = await request(app.getHttpServer())
      .post('/sale-invoices')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(requestSaleInvoiceBody());

    return request(app.getHttpServer())
      .put(`/sale-invoices/${response.body.id}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(requestSaleInvoiceBody())
      .expect(200);
  });

  // it('/sale-invoices (GET)', async () => {
  //   await request(app.getHttpServer())
  //     .post('/sale-invoices')
  //     .set('organization-id', orgainzationId)
  //     .set('Authorization', AuthorizationHeader)
  //     .send(requestSaleInvoiceBody());

  //   return request(app.getHttpServer())
  //     .get('/sale-invoices')
  //     .set('organization-id', orgainzationId)
  //     .set('Authorization', AuthorizationHeader)
  //     .expect(200);
  // });

  it('/sale-invoices/:id (GET)', async () => {
    const response = await request(app.getHttpServer())
      .post('/sale-invoices')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(requestSaleInvoiceBody());

    return request(app.getHttpServer())
      .get(`/sale-invoices/${response.body.id}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/sale-invoices/state (GET)', async () => {
    return request(app.getHttpServer())
      .get('/sale-invoices/state')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/sale-invoices/:id/payments (GET)', async () => {
    const response = await request(app.getHttpServer())
      .post('/sale-invoices')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(requestSaleInvoiceBody());

    return request(app.getHttpServer())
      .get(`/sale-invoices/${response.body.id}/payments`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/sale-invoices/:id/writeoff (POST)', async () => {
    const response = await request(app.getHttpServer())
      .post('/sale-invoices')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(requestSaleInvoiceBody());

    return request(app.getHttpServer())
      .post(`/sale-invoices/${response.body.id}/writeoff`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({
        expenseAccountId: await accountIdByCode('40011'),
        date: '2023-01-01',
        reason: 'Write off reason',
      })
      .expect(200);
  });

  it('/sale-invoices/:id/cancel-writeoff (POST)', async () => {
    const response = await request(app.getHttpServer())
      .post('/sale-invoices')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(requestSaleInvoiceBody());

    await request(app.getHttpServer())
      .post(`/sale-invoices/${response.body.id}/writeoff`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({
        expenseAccountId: await accountIdByCode('40011'),
        date: '2023-01-01',
        reason: 'Write off reason',
      });

    return request(app.getHttpServer())
      .post(`/sale-invoices/${response.body.id}/cancel-writeoff`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/sale-invoices/:id/deliver (PUT)', async () => {
    const response = await request(app.getHttpServer())
      .post('/sale-invoices')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({
        ...requestSaleInvoiceBody(),
        delivered: false,
      });

    return request(app.getHttpServer())
      .put(`/sale-invoices/${response.body.id}/deliver`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/sale-invoices/:id/mail (GET)', async () => {
    const response = await request(app.getHttpServer())
      .post('/sale-invoices')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(requestSaleInvoiceBody());

    return request(app.getHttpServer())
      .get(`/sale-invoices/${response.body.id}/mail`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/sale-invoices/:id/mail (POST)', async () => {
    const response = await request(app.getHttpServer())
      .post('/sale-invoices')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(requestSaleInvoiceBody());

    return request(app.getHttpServer())
      .post(`/sale-invoices/${response.body.id}/mail`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({
        subject: 'Email subject from here',
        to: 'a.bouhuolia@gmail.com',
        body: 'asfdasdf',
        attachInvoice: false,
      })
      .expect(200);
  });

  /*
   * #116: documents print the trading name, the VAT number only while VAT
   * registered, and the organisation's payment details.
   */
  describe('the printed invoice', () => {
    const api = () => request(app.getHttpServer());
    const authed = (req: request.Test) =>
      req
        .set('organization-id', orgainzationId)
        .set('Authorization', AuthorizationHeader);

    const saveSettings = (values: Record<string, string>) =>
      authed(api().put('/settings')).send({
        options: Object.entries(values).map(([key, value]) => ({
          group: 'sales_invoices',
          key,
          value,
        })),
      });

    const createInvoice = async (extra: Record<string, unknown> = {}) => {
      const body = { ...requestSaleInvoiceBody(), ...extra };
      const res = await authed(api().post('/sale-invoices'))
        .send(body)
        .expect(201);
      return { id: res.body.id as number, invoiceNo: body.invoiceNo };
    };

    const invoiceHtml = async (id: number) => {
      const res = await authed(api().get(`/sale-invoices/${id}/html`)).expect(
        200,
      );
      return res.text;
    };

    beforeAll(async () => {
      await authed(api().put('/organization'))
        .send({
          tradingName: 'Smith Plumbing',
          vatRegistered: true,
          vatNumber: 'GB123456789',
        })
        .expect(200);
      await saveSettings({
        payment_account_name: 'Smith Plumbing',
        payment_sort_code: '12-34-56',
        payment_account_number: '12345678',
        payment_reference: '',
      }).expect(200);
    });

    it('names the business "legal name trading as trading name"', async () => {
      const { id } = await createInvoice();
      expect(await invoiceHtml(id)).toMatch(/trading as Smith Plumbing/);
    });

    it('names the business "legal name trading as trading name" in the invoice email', async () => {
      const { id } = await createInvoice();
      const res = await authed(api().get(`/sale-invoices/${id}/mail`)).expect(
        200,
      );
      expect(res.body.company_name).toMatch(/ trading as Smith Plumbing$/);
    });

    it('prints the VAT number while the business is VAT registered', async () => {
      const { id } = await createInvoice();
      expect(await invoiceHtml(id)).toContain('VAT reg. no. GB123456789');
    });

    it('prints the payment details, quoting the invoice number by default', async () => {
      const { id, invoiceNo } = await createInvoice();
      const html = await invoiceHtml(id);

      expect(html).toContain('Payment details');
      expect(html).toContain('12-34-56');
      expect(html).toContain('12345678');
      expect(html).toMatch(new RegExp(`Reference</div><div[^>]*>${invoiceNo}`));
    });

    it('stores the sort code as its six digits', async () => {
      const res = await authed(api().get('/settings')).expect(200);
      const settings = res.body.settings ?? res.body;
      const sortCode = settings.find(
        (s: { key: string }) => s.key === 'payment_sort_code',
      );
      expect(sortCode.value).toBe('123456');
    });

    it('refuses a sort code that is not six digits', async () => {
      const res = await saveSettings({ payment_sort_code: '12-34-5' });
      expect(res.status).toBe(400);
      expect(res.body.errors[0].type).toBe('SETTING_VALUE_INVALID');
    });

    it('refuses an account number that is not eight digits', async () => {
      const res = await saveSettings({ payment_account_number: '1234567' });
      expect(res.status).toBe(400);
    });

    it('prints no payment details on a template that hides them', async () => {
      const template = await authed(api().post('/pdf-templates'))
        .send({
          template_name: 'No bank details',
          resource: 'SaleInvoice',
          attributes: { show_payment_details: false },
        })
        .expect(201);
      const { id } = await createInvoice({ pdfTemplateId: template.body.id });
      const html = await invoiceHtml(id);

      expect(html).not.toContain('Payment details');
      expect(html).not.toContain('12-34-56');
    });

    it('stops printing the VAT number once the business is no longer VAT registered', async () => {
      await authed(api().put('/organization'))
        .send({ vatRegistered: false })
        .expect(200);
      const { id } = await createInvoice();

      expect(await invoiceHtml(id)).not.toContain('VAT reg. no.');
    });

    it('prints no payment details once they are cleared', async () => {
      await saveSettings({ payment_account_number: '' }).expect(200);
      const { id } = await createInvoice();

      expect(await invoiceHtml(id)).not.toContain('Payment details');
    });
  });

  /**
   * #117: a free-text line names no item. It is booked to its own income
   * account, or the default income account, and never touches stock.
   */
  describe('free-text lines', () => {
    const api = () => request(app.getHttpServer());
    const authed = (req: request.Test) =>
      req
        .set('organization-id', orgainzationId)
        .set('Authorization', AuthorizationHeader);

    const invoiceBody = (lines: Record<string, unknown>[]) => ({
      ...requestSaleInvoiceBody(),
      discount: 0,
      entries: lines,
    });

    const createInvoice = async (lines: Record<string, unknown>[]) => {
      const res = await authed(api().post('/sale-invoices'))
        .send(invoiceBody(lines))
        .expect(201);
      return res.body.id as number;
    };

    it('seeds the default income account as Sales', async () => {
      expect(await defaultIncomeAccountId()).toBe(
        await accountIdByCode('50001'),
      );
    });

    describe('for an organisation made before free-text lines', () => {
      const MIGRATION = '20261123120000_seed_default_income_account';
      const saveDefault = (accountId: number) =>
        authed(api().put('/settings'))
          .send({
            options: [
              {
                group: 'sales',
                key: 'default_income_account',
                value: accountId,
              },
            ],
          })
          .expect(200);

      it('sets Sales as the default income account', async () => {
        await inTenantDatabase(orgainzationId, (knex) =>
          knex('settings')
            .where({ group: 'sales', key: 'default_income_account' })
            .delete(),
        );
        await rerunTenantMigration(app, orgainzationId, MIGRATION);

        expect(await defaultIncomeAccountId()).toBe(
          await accountIdByCode('50001'),
        );
      });

      it('keeps a default income account the organisation chose', async () => {
        await saveDefault(await accountIdByCode('50003'));
        await rerunTenantMigration(app, orgainzationId, MIGRATION);

        expect(await defaultIncomeAccountId()).toBe(
          await accountIdByCode('50003'),
        );
        await saveDefault(await accountIdByCode('50001'));
      });
    });

    it('saves a free-text line with no item, booked to the default income account', async () => {
      const id = await createInvoice([
        freeTextLine('Call-out charge', { index: 1 }),
      ]);
      const [line] = await storedLinesOf('SaleInvoice', id);

      expect(line.itemId).toBeNull();
      expect(line.costAccountId).toBeNull();
      expect(line.description).toBe('Call-out charge');
      expect(line.sellAccountId).toBe(await defaultIncomeAccountId());

      const res = await authed(api().get(`/sale-invoices/${id}`)).expect(200);
      expect(res.body.entries[0]).toMatchObject({
        item_id: null,
        line_name: 'Call-out charge',
      });
    });

    it('posts the line to the default income account, beside an item line', async () => {
      const id = await createInvoice([
        { index: 1, itemId, quantity: 1, rate: 100 },
        freeTextLine('Call-out charge'),
      ]);
      const legs = await fetchLegs('SaleInvoice', id);

      expectLeg(legs, { accountCode: '50002', credit: 100 }, 'item line');
      expectLeg(legs, { accountCode: '50001', credit: 80 }, 'free-text line');
    });

    it('posts the line to the income account chosen for it', async () => {
      const id = await createInvoice([
        freeTextLine('Call-out charge', {
          index: 1,
          sellAccountId: await accountIdByCode('50003'),
        }),
      ]);
      const legs = await fetchLegs('SaleInvoice', id);

      expectLeg(legs, { accountCode: '50003', credit: 80 }, 'free-text line');
      expect(legs.some((leg) => leg.accountCode === '50001')).toBe(false);
    });

    it('makes no inventory transactions', async () => {
      const id = await createInvoice([
        freeTextLine('Call-out charge', { index: 1 }),
      ]);

      expect(await inventoryTransactionsOf('SaleInvoice', id)).toEqual([]);
    });

    it('prints the description where the item name goes', async () => {
      const id = await createInvoice([
        { index: 1, itemId, quantity: 1, rate: 100, description: 'Parts' },
        freeTextLine('Emergency call-out charge'),
      ]);
      const res = await authed(api().get(`/sale-invoices/${id}/html`)).expect(
        200,
      );

      expect(res.text).toContain('Emergency call-out charge');
      expect(res.text.split('Emergency call-out charge')).toHaveLength(2);
    });

    it('names the line by its description in the invoice email', async () => {
      const id = await createInvoice([
        freeTextLine('Call-out charge', { index: 1 }),
      ]);
      const res = await authed(api().get(`/sale-invoices/${id}/mail`)).expect(
        200,
      );

      expect(res.body.entries[0].name).toBe('Call-out charge');
    });

    it('refuses a free-text line with no description', async () => {
      const res = await authed(api().post('/sale-invoices')).send(
        invoiceBody([{ index: 1, quantity: 1, rate: 10 }]),
      );

      expect(res.status).toBe(400);
      expect(res.body.errors[0].type).toBe(
        'FREE_TEXT_LINE_DESCRIPTION_REQUIRED',
      );
    });

    it('refuses a line account that is not an income account', async () => {
      const res = await authed(api().post('/sale-invoices')).send(
        invoiceBody([
          freeTextLine('Call-out charge', {
            index: 1,
            sellAccountId: await accountIdByCode('10001'),
          }),
        ]),
      );

      expect(res.status).toBe(400);
      expect(res.body.errors[0].type).toBe('ENTRY_INCOME_ACCOUNT_NOT_INCOME');
    });
  });
});
