import * as request from 'supertest';
import { app, AuthorizationHeader, orgainzationId } from './init-app-test';
import { inTenantDatabase } from './_utils/tenant-migrations';

// Signing a URL needs no S3 round trip, only a configured client, so
// placeholder credentials do. Set before init-app-test builds the app.
process.env.S3_ACCESS_KEY_ID = 'e2e-access-key';
process.env.S3_SECRET_ACCESS_KEY = 'e2e-secret-key';
process.env.S3_BUCKET = 'e2e-bucket';
process.env.S3_REGION = 'eu-west-2';

const key = 'e2e-receipt.pdf';

describe('Attachments (e2e)', () => {
  beforeAll(async () => {
    // Uploading needs a real bucket, so the document is recorded directly.
    await inTenantDatabase(orgainzationId, (knex) =>
      knex('documents').insert({
        key,
        mimeType: 'application/pdf',
        size: 1024,
        originName: 'receipt.pdf',
      }),
    );
  });

  it('/attachments/:id/presigned-url (GET)', async () => {
    const res = await request(app.getHttpServer())
      .get(`/attachments/${key}/presigned-url`)
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);

    expect(JSON.stringify(res.body)).toContain(key);
  });
});
