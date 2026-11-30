import * as request from 'supertest';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';
import {
  createCustomer,
  createServiceItem,
  getBaseCurrency,
} from './_utils/gl';
import { faker } from '@faker-js/faker';
import { accountIdByCode } from './_utils/accounts';
import { expectLeg, fetchLegs } from './_utils/gl';
import {
  freeTextLine,
  inventoryTransactionsOf,
  storedLinesOf,
} from './_utils/free-text-lines';

let customerId;
let itemId;

const requestCreditNote = () => ({
  customerId: customerId,
  creditNoteDate: '2020-02-02',
  branchId: 1,
  warehouseId: 1,
  entries: [
    {
      index: 1,
      itemId: itemId,
      quantity: 1,
      rate: 1000,
      description: "It's description here.",
    },
  ],
  discount: '100',
  discountType: 'amount',
});

describe('Credit Notes (e2e)', () => {
  beforeAll(async () => {
    customerId = await createCustomer(await getBaseCurrency());
    itemId = await createServiceItem();
  });

  it('/credit-notes (POST)', () => {
    return request(app.getHttpServer())
      .post('/credit-notes')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(requestCreditNote())
      .expect(201);
  });

  it('/credit-notes/:id (DELETE)', async () => {
    const response = await request(app.getHttpServer())
      .post('/credit-notes')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(requestCreditNote());
    const creditNoteId = response.body.id;

    return request(app.getHttpServer())
      .delete(`/credit-notes/${creditNoteId}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/credit-notes/:id (PUT)', async () => {
    const creditNote = requestCreditNote();
    const response = await request(app.getHttpServer())
      .post('/credit-notes')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(creditNote);
    const creditNoteId = response.body.id;

    return request(app.getHttpServer())
      .put(`/credit-notes/${creditNoteId}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(creditNote)
      .expect(200);
  });

  it('/credit-notes/:id/open (POST)', async () => {
    const response = await request(app.getHttpServer())
      .post('/credit-notes')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send(requestCreditNote());
    const creditNoteId = response.body.id;

    return request(app.getHttpServer())
      .put(`/credit-notes/${creditNoteId}/open`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  /**
   * #117: a free-text line on a credit note reverses income from its own
   * account and never touches stock.
   */
  describe('free-text lines', () => {
    const api = () => request(app.getHttpServer());
    const authed = (req: request.Test) =>
      req
        .set('organization-id', orgainzationId)
        .set('Authorization', AuthorizationHeader);

    const createCreditNote = async (lines: Record<string, unknown>[]) => {
      const res = await authed(api().post('/credit-notes'))
        .send({
          ...requestCreditNote(),
          creditNoteNumber: faker.string.uuid(),
          discount: 0,
          open: true,
          entries: lines,
        })
        .expect(201);
      return res.body.id as number;
    };

    it('saves a free-text line and posts it to the default income account', async () => {
      const id = await createCreditNote([
        { index: 1, itemId, quantity: 1, rate: 100 },
        freeTextLine('Goodwill refund'),
      ]);
      const lines = await storedLinesOf('CreditNote', id);
      const legs = await fetchLegs('CreditNote', id);

      expect(lines[1]).toMatchObject({
        itemId: null,
        description: 'Goodwill refund',
        sellAccountId: await accountIdByCode('50001'),
      });
      expectLeg(legs, { accountCode: '50002', debit: 100 }, 'item line');
      expectLeg(legs, { accountCode: '50001', debit: 80 }, 'free-text line');
      expect(await inventoryTransactionsOf('CreditNote', id)).toEqual([]);
    });

    it('posts the line to the income account chosen for it', async () => {
      const id = await createCreditNote([
        freeTextLine('Goodwill refund', {
          index: 1,
          sellAccountId: await accountIdByCode('50003'),
        }),
      ]);
      const legs = await fetchLegs('CreditNote', id);

      expectLeg(legs, { accountCode: '50003', debit: 80 }, 'free-text line');
    });

    it('prints the description where the item name goes', async () => {
      const id = await createCreditNote([
        freeTextLine('Goodwill refund', { index: 1 }),
      ]);
      const res = await authed(api().get(`/credit-notes/${id}`))
        .set('accept', 'application/json+html')
        .expect(200);
      const html = res.body.html_content ?? res.body.htmlContent;

      expect(html).toContain('Goodwill refund');
    });
  });
});
