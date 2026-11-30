import request = require('supertest');
import * as crypto from 'crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { FakeBillingService } from './_utils/fake-billing-service';
import {
  installApp,
  installedSlugs,
  launchApp,
  publishApp,
} from './_utils/marketplace';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

const SECRET = `secret-${crypto.randomBytes(16).toString('hex')}`;

let app: INestApplication;
let fake: FakeBillingService;
let org: OnboardedOrg;

const expectNotEntitled = (res: request.Response, slug: string) => {
  expect(res.status).toBe(403);
  expect(res.body.errors[0]).toMatchObject({
    type: 'APP_NOT_ENTITLED',
    payload: { app: slug },
  });
};

/** Moves the clock past the 60 seconds an answer is trusted for. */
const afterTheCacheExpires = async <T>(act: () => Promise<T>): Promise<T> => {
  const realNow = Date.now;
  const spy = jest
    .spyOn(Date, 'now')
    .mockImplementation(() => realNow() + 61_000);
  try {
    return await act();
  } finally {
    spy.mockRestore();
  }
};

beforeAll(async () => {
  fake = new FakeBillingService(SECRET);
  process.env.BILLING_SERVICE_URL = await fake.start();
  process.env.BILLING_SERVICE_ENTITLEMENTS_URL = fake.entitlementsUrl;
  process.env.BILLING_SERVICE_SIGNING_SECRET = SECRET;
  process.env.MARKETPLACE_LAUNCH_SECRET = 'launch-secret';

  // Imported only now: config is read when the module is created.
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

describe('App entitlement: the billing service answers', () => {
  beforeEach(() => {
    fake.entitlement = () => true;
  });

  it('refuses an install it says no to, leaving nothing installed', async () => {
    const { slug } = await publishApp(app);
    fake.entitlement = () => false;

    const res = await installApp(app, org, slug);

    expectNotEntitled(res, slug);
    expect(await installedSlugs(app, org)).not.toContain(slug);
  });

  it('allows an install and launch it says yes to', async () => {
    const { slug } = await publishApp(app, { requiresEntitlement: true });

    const installed = await installApp(app, org, slug);
    expect(installed.status).toBe(201);

    const launched = await launchApp(app, org, installed.body.installation.id);
    expect(launched.status).toBe(200);
    expect(launched.body.url).toContain('https://app.example.test/open');
  });

  it('signs what it asks, naming the organisation and app', async () => {
    const { slug } = await publishApp(app);
    await installApp(app, org, slug).expect(201);

    const check = fake.entitlementChecks.find((item) => item.app === slug);
    expect(check).toMatchObject({
      organizationId: org.organizationId,
      signatureValid: true,
    });
  });

  it('refuses a launch once it says no', async () => {
    const { slug } = await publishApp(app);
    const installed = await installApp(app, org, slug).expect(201);
    fake.entitlement = () => false;

    const res = await afterTheCacheExpires(() =>
      launchApp(app, org, installed.body.installation.id),
    );

    expectNotEntitled(res, slug);
  });

  it('uses a cached answer within 60 seconds, without asking again', async () => {
    const { slug } = await publishApp(app);
    const installed = await installApp(app, org, slug).expect(201);
    const checks = () =>
      fake.entitlementChecks.filter((item) => item.app === slug).length;
    expect(checks()).toBe(1);
    fake.entitlement = () => false;

    await launchApp(app, org, installed.body.installation.id).expect(200);

    expect(checks()).toBe(1);
  });

  it('uses the last answer when the service fails', async () => {
    const { slug } = await publishApp(app);
    const installed = await installApp(app, org, slug).expect(201);
    fake.entitlement = () => 503;

    await afterTheCacheExpires(() =>
      launchApp(app, org, installed.body.installation.id).expect(200),
    );
  });
});

describe('App entitlement: the requires-entitlement flag', () => {
  it('comes from the listing, and is shown on it', async () => {
    const flagged = await publishApp(app, { requiresEntitlement: true });
    const unflagged = await publishApp(app);

    const listing = (slug: string) =>
      request(app.getHttpServer())
        .get(`/marketplace/apps/${slug}`)
        .set('Authorization', org.authorization)
        .set('organization-id', org.organizationId)
        .expect(200);

    expect((await listing(flagged.slug)).body.requires_entitlement).toBe(true);
    expect((await listing(unflagged.slug)).body.requires_entitlement).toBe(
      false,
    );
  });
});

// Last: stops the fake for good.
describe('App entitlement: the billing service is unreachable', () => {
  let cachedInstallationId: number;
  let flagged: string;
  let unflagged: string;

  beforeAll(async () => {
    fake.entitlement = () => true;
    const cached = await publishApp(app, { requiresEntitlement: true });
    const installed = await installApp(app, org, cached.slug).expect(201);
    cachedInstallationId = installed.body.installation.id;

    flagged = (await publishApp(app, { requiresEntitlement: true })).slug;
    unflagged = (await publishApp(app)).slug;

    await fake.stop();
  }, 60_000);

  it('still launches on the cached answer, even an expired one', async () => {
    await launchApp(app, org, cachedInstallationId).expect(200);
    await afterTheCacheExpires(() =>
      launchApp(app, org, cachedInstallationId).expect(200),
    );
  });

  it('with no answer at all, refuses an app that requires entitlement', async () => {
    expectNotEntitled(await installApp(app, org, flagged), flagged);
  });

  it('with no answer at all, allows an app that does not', async () => {
    await installApp(app, org, unflagged).expect(201);
  });
});
