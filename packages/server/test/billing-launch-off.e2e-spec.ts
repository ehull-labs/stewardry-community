import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

/** With no billing launch configured there is nothing for the webapp to open. */

let app: INestApplication;
let org: OnboardedOrg;

beforeAll(async () => {
  delete process.env.BILLING_SERVICE_LAUNCH_URL;
  delete process.env.BILLING_LAUNCH_SECRET;

  const { AppModule } = await import('../src/modules/App/App.module');
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleFixture.createNestApplication();
  await app.init();

  org = await createOnboardedOrg(app);
}, 300_000);

afterAll(async () => {
  await app?.close();
});

describe('Billing launch: not configured', () => {
  it('has no launch to sign', async () => {
    await request(app.getHttpServer())
      .post('/billing/launch')
      .set('organization-id', org.organizationId)
      .set('Authorization', org.authorization)
      .expect(404);
  });

  it('tells the webapp there is no launch', async () => {
    const res = await request(app.getHttpServer())
      .get('/organization/current')
      .set('organization-id', org.organizationId)
      .set('Authorization', org.authorization)
      .expect(200);

    expect(res.body.billing_launch_available).toBe(false);
  });
});
