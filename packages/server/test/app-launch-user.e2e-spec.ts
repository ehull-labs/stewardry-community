import request = require('supertest');
import * as crypto from 'crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { FakeBillingService } from './_utils/fake-billing-service';
import {
  installApp,
  launchApp,
  publishApp,
  setListing,
} from './_utils/marketplace';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

const LAUNCH_SECRET = `launch-${crypto.randomBytes(16).toString('hex')}`;
const SIGNING_SECRET = `signing-${crypto.randomBytes(16).toString('hex')}`;

let app: INestApplication;
let fake: FakeBillingService;
let org: OnboardedOrg;

/** The HMAC an app computes for itself, from the values it was handed. */
const hmac = (...fields: string[]) =>
  crypto
    .createHmac('sha256', LAUNCH_SECRET)
    .update(fields.join('\n'))
    .digest('hex');

/** Publishes and installs an app, and returns the URL of a fresh launch. */
const launchNewApp = async ({ includesUser }: { includesUser: boolean }) => {
  const { slug } = await publishApp(app, { launchIncludesUser: includesUser });
  const installed = await installApp(app, org, slug).expect(201);
  const launched = await launchApp(
    app,
    org,
    installed.body.installation.id,
  ).expect(200);

  return new URL(launched.body.url);
};

beforeAll(async () => {
  fake = new FakeBillingService(SIGNING_SECRET);
  process.env.BILLING_SERVICE_URL = await fake.start();
  process.env.BILLING_SERVICE_SIGNING_SECRET = SIGNING_SECRET;
  process.env.MARKETPLACE_LAUNCH_SECRET = LAUNCH_SECRET;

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
  await fake?.stop();
});

describe('App launch: the flag is on', () => {
  it('carries uid, and signs it over org, inst, exp, uid and app', async () => {
    const url = await launchNewApp({ includesUser: true });
    const params = url.searchParams;

    expect([...params.keys()]).toEqual([
      'org',
      'inst',
      'exp',
      'app',
      'uid',
      'sig',
    ]);
    expect(params.get('sig')).toBe(
      hmac(
        params.get('org'),
        params.get('inst'),
        params.get('exp'),
        params.get('uid'),
        params.get('app'),
      ),
    );
  });

  it('names the same account id the billing events carry', async () => {
    await fake.waitFor(
      () =>
        fake.eventsOf('organization.created', org.organizationId).length > 0,
    );
    const [created] = fake.eventsOf('organization.created', org.organizationId);

    const url = await launchNewApp({ includesUser: true });

    expect(url.searchParams.get('uid')).toBe(
      String(created.body.data.owner.user_id),
    );
  });

  it('does not verify with uid stripped', async () => {
    const params = (await launchNewApp({ includesUser: true })).searchParams;

    expect(params.get('sig')).not.toBe(
      hmac(
        params.get('org'),
        params.get('inst'),
        params.get('exp'),
        params.get('app'),
      ),
    );
  });

  it('does not verify with a different uid', async () => {
    const params = (await launchNewApp({ includesUser: true })).searchParams;
    const someoneElse = String(Number(params.get('uid')) + 1);

    expect(params.get('sig')).not.toBe(
      hmac(
        params.get('org'),
        params.get('inst'),
        params.get('exp'),
        someoneElse,
        params.get('app'),
      ),
    );
  });

  it('replaces a uid the publisher left in their launch url', async () => {
    const { slug } = await publishApp(app, {
      launchUrl: 'https://app.example.test/open?uid=999999',
      launchIncludesUser: true,
    });
    const installed = await installApp(app, org, slug).expect(201);

    const launched = await launchApp(
      app,
      org,
      installed.body.installation.id,
    ).expect(200);

    const uids = new URL(launched.body.url).searchParams.getAll('uid');
    expect(uids).toEqual([String(org.userId)]);
  });
});

describe('App launch: the flag is off', () => {
  it('is the format without uid, byte for byte', async () => {
    const url = await launchNewApp({ includesUser: false });
    const params = url.searchParams;
    const org_ = params.get('org');
    const inst = params.get('inst');
    const exp = params.get('exp');
    const slug = params.get('app');

    expect(url.toString()).toBe(
      `https://app.example.test/open?org=${org_}&inst=${inst}&exp=${exp}` +
        `&app=${slug}&sig=${hmac(org_, inst, exp, slug)}`,
    );
  });

  it('does not verify with a uid added', async () => {
    const params = (await launchNewApp({ includesUser: false })).searchParams;

    expect(params.get('sig')).not.toBe(
      hmac(
        params.get('org'),
        params.get('inst'),
        params.get('exp'),
        String(org.userId),
        params.get('app'),
      ),
    );
  });

  it('goes back to the old format when turned off again', async () => {
    const published = await publishApp(app, { launchIncludesUser: true });
    const { slug } = await setListing(app, published, {
      launchIncludesUser: false,
    });
    const installed = await installApp(app, org, slug).expect(201);

    const launched = await launchApp(
      app,
      org,
      installed.body.installation.id,
    ).expect(200);

    expect(new URL(launched.body.url).searchParams.has('uid')).toBe(false);
  });
});
