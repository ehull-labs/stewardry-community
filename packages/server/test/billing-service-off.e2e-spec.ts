import request = require('supertest');
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { BillingEventQueue } from '../src/modules/BillingService/BillingService.constants';
import { FakeBillingService } from './_utils/fake-billing-service';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

/**
 * With no billing service configured, nothing is sent and nothing changes.
 * A fake billing service is listening, but the core is never told about it.
 */
let app: INestApplication;
let fake: FakeBillingService;
let org: OnboardedOrg;

beforeAll(async () => {
  fake = new FakeBillingService('unused');
  await fake.start();
  delete process.env.BILLING_SERVICE_URL;
  delete process.env.BILLING_SERVICE_TOKEN;
  delete process.env.BILLING_SERVICE_SIGNING_SECRET;

  const { AppModule } = await import('../src/modules/App/App.module');
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleFixture.createNestApplication();
  await app.init();

  org = await createOnboardedOrg(app, {
    signup: { referralCode: 'friend-42' },
  });
}, 300_000);

afterAll(async () => {
  await app?.close();
  await fake?.stop();
});

describe('Billing service: not configured', () => {
  it('refuses every billing-service call, whatever the token', async () => {
    for (const token of ['', 'undefined', 'anything']) {
      await request(app.getHttpServer())
        .get(`/billing-service/organizations/${org.organizationId}/plan`)
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
    }
  });

  it('signs up with a referral code and edits the organisation as before', async () => {
    await request(app.getHttpServer())
      .put('/organization')
      .set('Authorization', org.authorization)
      .set('organization-id', org.organizationId)
      .send({
        name: 'Unchanged Ltd',
        baseCurrency: 'GBP',
        location: 'GB',
        language: 'en',
        fiscalYear: 'april',
        timezone: 'Europe/London',
      })
      .expect(200);
    await request(app.getHttpServer())
      .get('/organization/current')
      .set('Authorization', org.authorization)
      .set('organization-id', org.organizationId)
      .expect(200);
  });

  it('queues and sends no events', async () => {
    // Long enough for a queued event to have been delivered, had one been.
    await new Promise((resolve) => setTimeout(resolve, 3_000));
    expect(fake.received).toEqual([]);

    // The queue is shared with other suites, so look for this org only.
    const queue = app.get<Queue>(getQueueToken(BillingEventQueue));
    const jobs = await queue.getJobs([
      'waiting',
      'delayed',
      'active',
      'completed',
      'failed',
    ]);
    expect(
      jobs.filter(
        (job) => job?.data?.envelope?.organization_id === org.organizationId,
      ),
    ).toEqual([]);
  }, 30_000);
});
