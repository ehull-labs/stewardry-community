import request = require('supertest');
import { Knex } from 'knex';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  installApp,
  publishApp,
  SCOPE,
  setListing,
} from './_utils/marketplace';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

/**
 * A listing that asks for more never widens an installation by itself. The
 * installed apps page shows what it wants, and someone who may manage the
 * organisation's apps approves it.
 */

const WIDER = 'bills:read';

let app: INestApplication;
let org: OnboardedOrg;
let otherOrg: OnboardedOrg;
let systemKnex: Knex;

const asOwner = (
  method: 'get' | 'post',
  path: string,
  who: OnboardedOrg = org,
) =>
  request(app.getHttpServer())
    [method](path)
    .set('Authorization', who.authorization)
    .set('organization-id', who.organizationId);

const installation = async (id: number) => {
  const res = await asOwner('get', '/marketplace/installations').expect(200);
  const rows = Array.isArray(res.body) ? res.body : res.body.data;
  return rows.find((row) => row.id === id);
};

const keyScopes = async (installationId: number): Promise<string[]> => {
  const key = await systemKnex('api_keys')
    .where({ appInstallationId: installationId })
    .whereNull('revokedAt')
    .first();
  const scopes = key.scopes;
  return typeof scopes === 'string' ? JSON.parse(scopes) : scopes;
};

/** Installs an app, then widens its listing as the app list or an import would. */
const installThenWiden = async () => {
  const published = await publishApp(app);
  const installed = await installApp(app, org, published.slug).expect(201);
  await setListing(app, published, { scopes: [SCOPE, WIDER] });
  return {
    id: installed.body.installation.id as number,
    appKey: installed.body.api_key.key as string,
    published,
  };
};

const approve = (id: number, who: OnboardedOrg = org) =>
  asOwner('post', `/marketplace/installations/${id}/approve-scopes`, who);

beforeAll(async () => {
  process.env.MARKETPLACE_LAUNCH_SECRET = 'launch-secret';

  const { AppModule } = await import('../src/modules/App/App.module');
  const { SystemKnexConnection } = await import(
    '../src/modules/System/SystemDB/SystemDB.constants'
  );
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleFixture.createNestApplication();
  await app.init();
  systemKnex = app.get(SystemKnexConnection, { strict: false });

  org = await createOnboardedOrg(app);
  otherOrg = await createOnboardedOrg(app);
}, 300_000);

afterAll(async () => {
  await app?.close();
});

describe('App scopes: a wider listing', () => {
  it('does not widen the grant or its key, and says what it wants', async () => {
    const { id } = await installThenWiden();

    const row = await installation(id);
    expect(row.scopes_granted).toEqual([SCOPE]);
    expect(row.pending_scopes.map((s) => s.scope)).toEqual([WIDER]);
    expect(row.pending_scopes[0].label).toBe('View your bills');
    expect(await keyScopes(id)).toEqual([SCOPE]);
  });

  it('widens exactly to the listing once approved, key included', async () => {
    const { id } = await installThenWiden();

    const approved = await approve(id).expect(200);

    expect(approved.body.scopes_granted).toEqual([SCOPE, WIDER]);
    expect(approved.body.pending_scopes).toEqual([]);
    expect((await installation(id)).scopes_granted).toEqual([SCOPE, WIDER]);
    expect(await keyScopes(id)).toEqual([SCOPE, WIDER]);
  });

  it('has nothing pending for an installation whose listing did not change', async () => {
    const published = await publishApp(app);
    const installed = await installApp(app, org, published.slug).expect(201);

    const row = await installation(installed.body.installation.id);
    expect(row.pending_scopes).toEqual([]);
  });

  it('never puts a scope declined at install back as new', async () => {
    const published = await publishApp(app, { scopes: [SCOPE, WIDER] });
    // installApp consents to SCOPE only: WIDER is unticked.
    const installed = await installApp(app, org, published.slug).expect(201);
    const id = installed.body.installation.id;

    expect((await installation(id)).pending_scopes).toEqual([]);
    const approved = await approve(id).expect(200);
    expect(approved.body.scopes_granted).toEqual([SCOPE]);
    expect(await keyScopes(id)).toEqual([SCOPE]);
  });

  it('asks again for a scope the listing dropped and later added back', async () => {
    const { id, published } = await installThenWiden();
    await approve(id).expect(200);

    await setListing(app, published, { scopes: [SCOPE] });
    expect((await installation(id)).scopes_granted).toEqual([SCOPE]);
    await setListing(app, published, { scopes: [SCOPE, WIDER] });

    const row = await installation(id);
    expect(row.scopes_granted).toEqual([SCOPE]);
    expect(row.pending_scopes.map((s) => s.scope)).toEqual([WIDER]);
  });

  it("refuses another organisation's installation, changing nothing", async () => {
    const { id } = await installThenWiden();

    await approve(id, otherOrg).expect(404);
    expect((await installation(id)).scopes_granted).toEqual([SCOPE]);
  });

  it("refuses the app's own key", async () => {
    const { id, appKey } = await installThenWiden();

    const res = await request(app.getHttpServer())
      .post(`/marketplace/installations/${id}/approve-scopes`)
      .set('Authorization', `Bearer ${appKey}`)
      .set('organization-id', org.organizationId);

    expect(res.status).toBe(403);
    expect(await keyScopes(id)).toEqual([SCOPE]);
  });

  it('answers 404 for an installation that is not here', async () => {
    await approve(999999).expect(404);
  });
});
