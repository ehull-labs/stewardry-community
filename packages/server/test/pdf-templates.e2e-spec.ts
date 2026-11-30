import * as request from 'supertest';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';

describe('Pdf Templates (e2e)', () => {
  it('/pdf-templates (POST)', () => {
    return request(app.getHttpServer())
      .post('/pdf-templates')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .send({
        template_name: 'Standard',
        resource: 'SaleInvoice',
        attributes: {},
      })
      .expect(201);
  });

  it('/pdf-templates (DELETE)', async () => {
    const response = await request(app.getHttpServer())
      .post('/pdf-templates')
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .send({
        template_name: 'Standard',
        resource: 'SaleInvoice',
        attributes: {},
      });
    const pdfTemplateId = response.body.id;

    return request(app.getHttpServer())
      .delete(`/pdf-templates/${pdfTemplateId}`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
  });

  it('/pdf-templates/:id (GET)', async () => {
    const response = await request(app.getHttpServer())
      .post('/pdf-templates')
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .send({
        template_name: 'Standard',
        resource: 'SaleInvoice',
        attributes: {},
      });
    const pdfTemplateId = response.body.id;

    return request(app.getHttpServer())
      .get(`/pdf-templates/${pdfTemplateId}`)
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .expect(200);
  });

  it('/pdf-templates/:id/assign-default (POST)', async () => {
    const response = await request(app.getHttpServer())
      .post('/pdf-templates')
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .send({
        template_name: 'Standard',
        resource: 'SaleInvoice',
        attributes: {},
      });
    const pdfTemplateId = response.body.id;

    return request(app.getHttpServer())
      .put(`/pdf-templates/${pdfTemplateId}/assign-default`)
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .expect(200);
  });

  it('keeps the document title typed on a template', async () => {
    const response = await request(app.getHttpServer())
      .post('/pdf-templates')
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .send({
        template_name: 'Titled',
        resource: 'SaleInvoice',
        attributes: { document_title: 'Tax Invoice' },
      })
      .expect(201);

    const template = await request(app.getHttpServer())
      .get(`/pdf-templates/${response.body.id}`)
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .expect(200);

    expect(template.body.attributes.document_title).toBe('Tax Invoice');
  });

  it('/pdf-templates/state (GET) says whether the organisation is VAT registered', async () => {
    const state = await request(app.getHttpServer())
      .get('/pdf-templates/state')
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .expect(200);

    expect(typeof state.body.vat_registered).toBe('boolean');
  });

  it('/pdf-templates/state (GET) carries the payment details once filled in', async () => {
    const state = () =>
      request(app.getHttpServer())
        .get('/pdf-templates/state')
        .set('Authorization', AuthorizationHeader)
        .set('organization-id', orgainzationId)
        .expect(200);

    expect((await state()).body.payment_details ?? null).toBeNull();

    await request(app.getHttpServer())
      .put('/settings')
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .send({
        options: [
          ['payment_account_name', 'Budd and Todd Ltd'],
          ['payment_sort_code', '01-02-03'],
          ['payment_account_number', '01234567'],
        ].map(([key, value]) => ({ group: 'sales_invoices', key, value })),
      })
      .expect(200);

    expect((await state()).body.payment_details).toEqual({
      account_name: 'Budd and Todd Ltd',
      sort_code: '010203',
      account_number: '01234567',
      reference: '',
    });
  });

  it('keeps a template hiding the payment details', async () => {
    const response = await request(app.getHttpServer())
      .post('/pdf-templates')
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .send({
        template_name: 'Hidden bank details',
        resource: 'SaleInvoice',
        attributes: { show_payment_details: false },
      })
      .expect(201);

    const template = await request(app.getHttpServer())
      .get(`/pdf-templates/${response.body.id}`)
      .set('Authorization', AuthorizationHeader)
      .set('organization-id', orgainzationId)
      .expect(200);

    expect(template.body.attributes.show_payment_details).toBe(false);
  });
});
