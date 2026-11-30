import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';
import { accountIdByCode } from './_utils/accounts';
import { expectLeg, fetchLegs } from './_utils/gl';
import {
  freeTextLine,
  inventoryTransactionsOf,
  storedLinesOf,
} from './_utils/free-text-lines';

let customerId;
let itemId;

const makeEstimateRequest = ({ ...props } = {}) => ({
  customerId: customerId,
  estimateDate: '2022-02-02',
  expirationDate: '2022-03-02',
  delivered: false,
  estimateNumber: faker.string.uuid(),
  discount: 100,
  discountType: 'amount',
  entries: [
    {
      index: 1,
      itemId: itemId,
      quantity: 3,
      rate: 1000,
      description: "It's description here.",
    },
  ],
  ...props,
});

describe('Sale Estimates (e2e)', () => {
  beforeAll(async () => {
    const customer = await request(app.getHttpServer())
      .post('/customers')
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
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
        name: faker.commerce.productName(),
        type: 'inventory',
        sellable: true,
        purchasable: true,
        sellAccountId: await accountIdByCode('50002'),
        costAccountId: await accountIdByCode('40002'),
        costPrice: 100,
        sellPrice: 100,
      });
    itemId = item.body.id;
  });

  it('/sale-estimates (POST)', async () => {
    return request(app.getHttpServer())
      .post('/sale-estimates')
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .send(makeEstimateRequest())
      .expect(201);
  });

  it('/sale-estimates (POST) should reject expiration date before estimate date', async () => {
    const response = await request(app.getHttpServer())
      .post('/sale-estimates')
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .send(
        makeEstimateRequest({
          estimateDate: '2022-02-02',
          expirationDate: '2022-01-01',
        }),
      )
      .expect(400);

    expect(response.body.errors[0].type).toBe(
      'SALE_ESTIMATE_EXPIRATION_DATE_INVALID',
    );
  });

  it('/sale-estimates (DELETE)', async () => {
    const response = await request(app.getHttpServer())
      .post('/sale-estimates')
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .send(makeEstimateRequest());

    const estimateId = response.body.id;

    return request(app.getHttpServer())
      .delete(`/sale-estimates/${estimateId}`)
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .expect(200);
  });

  it('/sale-estimates/state (GET)', async () => {
    return request(app.getHttpServer())
      .get('/sale-estimates/state')
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .expect(200);
  });

  it('/sale-estimates/:id (GET)', async () => {
    const response = await request(app.getHttpServer())
      .post('/sale-estimates')
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .send(makeEstimateRequest());

    const estimateId = response.body.id;

    return request(app.getHttpServer())
      .get(`/sale-estimates/${estimateId}`)
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .expect(200);
  });

  it('/sale-estimates/:id/approve (PUT)', async () => {
    const response = await request(app.getHttpServer())
      .post('/sale-estimates')
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .send({ ...makeEstimateRequest(), delivered: true });

    const estimateId = response.body.id;

    return request(app.getHttpServer())
      .put(`/sale-estimates/${estimateId}/approve`)
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .expect(200);
  });

  it('/sale-estimates/:id/reject (PUT)', async () => {
    const response = await request(app.getHttpServer())
      .post('/sale-estimates')
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .send({ ...makeEstimateRequest(), delivered: true });

    const estimateId = response.body.id;

    return request(app.getHttpServer())
      .put(`/sale-estimates/${estimateId}/reject`)
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .expect(200);
  });

  it('/sale-estimates (GET)', async () => {
    return request(app.getHttpServer())
      .get('/sale-estimates')
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .expect(200);
  });

  it('/sale-estimates/:id/mail (GET)', async () => {
    const response = await request(app.getHttpServer())
      .post('/sale-estimates')
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .send(makeEstimateRequest());

    return request(app.getHttpServer())
      .get(`/sale-estimates/${response.body.id}/mail`)
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .expect(200);
  });

  it('/sale-estimates/:id/mail (POST)', async () => {
    const response = await request(app.getHttpServer())
      .post('/sale-estimates')
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .send(makeEstimateRequest());

    return request(app.getHttpServer())
      .post(`/sale-estimates/${response.body.id}/mail`)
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

  describe('as quotes', () => {
    const titleOf = (html: string) => html.match(/<h1[^>]*>([^<]*)<\/h1>/)?.[1];

    const createQuote = async (props = {}) => {
      const res = await request(app.getHttpServer())
        .post('/sale-estimates')
        .set('Authorization', AuthorizationHeader)
        .set('organization-id', orgainzationId)
        .send(makeEstimateRequest(props))
        .expect(201);
      return res.body.id;
    };

    const quoteHtml = async (id: number) => {
      const res = await request(app.getHttpServer())
        .get(`/sale-estimates/${id}`)
        .set('Authorization', AuthorizationHeader)
        .set('organization-id', orgainzationId)
        .set('accept', 'application/json+html')
        .expect(200);
      return res.body.html_content ?? res.body.htmlContent;
    };

    it("numbers a new organisation's quotes QU-", async () => {
      const id = await createQuote({ estimateNumber: undefined });
      const res = await request(app.getHttpServer())
        .get(`/sale-estimates/${id}`)
        .set('Authorization', AuthorizationHeader)
        .set('organization-id', orgainzationId)
        .expect(200);

      expect(res.body.estimate_number).toMatch(/^QU-\d+$/);
    });

    it('titles the document "Quote" by default', async () => {
      const id = await createQuote();

      expect(titleOf(await quoteHtml(id))).toBe('Quote');
    });

    it("prints the template's typed document title", async () => {
      const template = await request(app.getHttpServer())
        .post('/pdf-templates')
        .set('Authorization', AuthorizationHeader)
        .set('organization-id', orgainzationId)
        .send({
          template_name: 'Titled',
          resource: 'SaleEstimate',
          attributes: { document_title: 'Price Quote' },
        })
        .expect(201);
      const id = await createQuote({ pdfTemplateId: template.body.id });

      expect(titleOf(await quoteHtml(id))).toBe('Price Quote');
    });

    it('offers a quote email subject by default', async () => {
      const id = await createQuote();
      const res = await request(app.getHttpServer())
        .get(`/sale-estimates/${id}/mail`)
        .set('Authorization', AuthorizationHeader)
        .set('organization-id', orgainzationId)
        .expect(200);

      expect(res.body.subject).toMatch(/^Quote /);
      expect(JSON.stringify(res.body)).not.toMatch(/\bEstimate\b/);
    });
  });

  /**
   * #117: a quote can carry free-text lines, and converting it to an invoice
   * keeps them, booked to the account the quote line names.
   */
  describe('free-text lines', () => {
    const api = () => request(app.getHttpServer());
    const authed = (req: request.Test) =>
      req
        .set('organization-id', orgainzationId)
        .set('Authorization', AuthorizationHeader);

    const createQuote = async (lines: Record<string, unknown>[]) => {
      const res = await authed(api().post('/sale-estimates'))
        .send(makeEstimateRequest({ discount: 0, entries: lines }))
        .expect(201);
      return res.body.id as number;
    };

    it('saves a free-text line on a quote, with the default income account', async () => {
      const id = await createQuote([
        { index: 1, itemId, quantity: 1, rate: 100 },
        freeTextLine('Site survey'),
      ]);
      const lines = await storedLinesOf('SaleEstimate', id);

      expect(lines[1].itemId).toBeNull();
      expect(lines[1].description).toBe('Site survey');
      expect(lines[1].sellAccountId).toBe(await accountIdByCode('50001'));
      expect(await inventoryTransactionsOf('SaleEstimate', id)).toEqual([]);
    });

    it('prints the description where the item name goes', async () => {
      const id = await createQuote([freeTextLine('Site survey', { index: 1 })]);
      const res = await authed(api().get(`/sale-estimates/${id}`))
        .set('accept', 'application/json+html')
        .expect(200);
      const html = res.body.html_content ?? res.body.htmlContent;

      expect(html).toContain('Site survey');
    });

    it('keeps free-text lines when the quote is converted to an invoice', async () => {
      const quoteId = await createQuote([
        { index: 1, itemId, quantity: 1, rate: 100 },
        freeTextLine('Site survey', {
          sellAccountId: await accountIdByCode('50003'),
        }),
      ]);
      const quote = await authed(
        api().get(`/sale-estimates/${quoteId}`),
      ).expect(200);

      // The webapp opens a new invoice with the quote's lines, as they are.
      const invoice = await authed(api().post('/sale-invoices'))
        .send({
          customerId,
          invoiceDate: '2022-02-03',
          dueDate: '2022-03-03',
          invoiceNo: faker.string.uuid(),
          delivered: true,
          fromEstimateId: quoteId,
          entries: quote.body.entries.map((entry) => ({
            index: entry.index,
            itemId: entry.item_id,
            description: entry.description,
            quantity: entry.quantity,
            rate: entry.rate,
            sellAccountId: entry.sell_account_id,
          })),
        })
        .expect(201);
      const lines = await storedLinesOf('SaleInvoice', invoice.body.id);

      expect(lines).toHaveLength(2);
      expect(lines[1]).toMatchObject({
        itemId: null,
        description: 'Site survey',
        sellAccountId: await accountIdByCode('50003'),
      });
      const legs = await fetchLegs('SaleInvoice', invoice.body.id);
      expectLeg(legs, { accountCode: '50003', credit: 80 }, 'free-text line');
      expect(
        (await inventoryTransactionsOf('SaleInvoice', invoice.body.id)).filter(
          (t) => t.itemId == null,
        ),
      ).toEqual([]);
    });
  });
});
