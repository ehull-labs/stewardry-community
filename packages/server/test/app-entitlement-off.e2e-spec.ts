import * as crypto from 'crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { FakeBillingService } from './_utils/fake-billing-service';
import { installApp, launchApp, publishApp } from './_utils/marketplace';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

/**
 * With no billing service configured, install and launch behave as before. A
 * fake billing service is listening and would say no, but the core is never
 * told about it.
 */

let app: INestApplication;
let fake: FakeBillingService;
let org: OnboardedOrg;

beforeAll(async () => {
  fake = new FakeBillingService(crypto.randomBytes(16).toString('hex'));
  fake.entitlement = () => false;
  await fake.start();
  delete process.env.BILLING_SERVICE_URL;
  delete process.env.BILLING_SERVICE_ENTITLEMENTS_URL;
  delete process.env.BILLING_SERVICE_SIGNING_SECRET;
  process.env.MARKETPLACE_LAUNCH_SECRET = 'launch-secret';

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
  await fake?.stop();
});

describe('App entitlement: no billing service', () => {
  it('installs and launches even an app that requires entitlement', async () => {
    const { slug } = await publishApp(app, { requiresEntitlement: true });

    const installed = await installApp(app, org, slug).expect(201);
    await launchApp(app, org, installed.body.installation.id).expect(200);

    expect(fake.entitlementChecks).toHaveLength(0);
  });
});
