import * as crypto from 'crypto';
import {
  AppListError,
  appListPublicKeyFrom,
  ExistingAppRow,
  isAppListSignatureValid,
  parseAppList,
  planAppListSync,
} from './AppList';
import { AppSource, AppStatus } from '../Marketplace.types';

const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
const PUBLIC_KEY = publicKey
  .export({ format: 'der', type: 'spki' })
  .toString('base64');

const body = (value: unknown) => Buffer.from(JSON.stringify(value));
const sign = (bytes: Buffer, key = privateKey) =>
  crypto.sign(null, bytes, key).toString('base64');

const entry = (overrides: Record<string, unknown> = {}) => ({
  slug: 'pine',
  name: 'Pine',
  publisher_name: 'Stewardry',
  short_description: null,
  description: null,
  icon_url: null,
  website_url: null,
  support_url: null,
  scopes_requested: ['manual_journals:write', 'accounts:read'],
  webhook_url: null,
  webhook_events: [],
  redirect_uri: null,
  install_url: 'https://pine.example.com/key',
  requires_entitlement: true,
  launch_includes_user: false,
  status: 'published',
  on_sale: true,
  ...overrides,
});

const list = (apps: unknown[], issued_at = '2026-11-14T09:00:00.000Z') =>
  body({ version: 1, issued_at, apps });

const row = (overrides: Partial<ExistingAppRow> = {}): ExistingAppRow => ({
  id: 7,
  slug: 'pine',
  source: AppSource.Local,
  status: AppStatus.Published,
  scopesRequested: ['manual_journals:write', 'accounts:read'],
  installUrl: 'https://pine.example.com/key',
  publishedAt: new Date('2026-10-01'),
  ...overrides,
});

const NOW = new Date('2026-11-14T10:00:00Z');

describe('app list signature', () => {
  const key = appListPublicKeyFrom(PUBLIC_KEY);

  it('accepts the signature over the exact bytes', () => {
    const bytes = list([entry()]);
    expect(isAppListSignatureValid(bytes, sign(bytes), key)).toBe(true);
  });

  it('rejects a body changed after signing', () => {
    const bytes = list([entry()]);
    const signature = sign(bytes);
    const tampered = list([entry({ scopes_requested: ['accounts:write'] })]);
    expect(isAppListSignatureValid(tampered, signature, key)).toBe(false);
  });

  it('rejects a missing or foreign signature', () => {
    const bytes = list([entry()]);
    const other = crypto.generateKeyPairSync('ed25519').privateKey;
    expect(isAppListSignatureValid(bytes, undefined, key)).toBe(false);
    expect(isAppListSignatureValid(bytes, 'not base64!', key)).toBe(false);
    expect(isAppListSignatureValid(bytes, sign(bytes, other), key)).toBe(false);
  });

  it('refuses a key that is not Ed25519', () => {
    const rsa = crypto
      .generateKeyPairSync('rsa', { modulusLength: 1024 })
      .publicKey.export({ format: 'der', type: 'spki' })
      .toString('base64');
    expect(() => appListPublicKeyFrom(rsa)).toThrow(AppListError);
    expect(() => appListPublicKeyFrom('nonsense')).toThrow(AppListError);
  });
});

describe('parseAppList', () => {
  it('parses a well-formed list', () => {
    const parsed = parseAppList(list([entry()]));
    expect(parsed.issuedAt.toISOString()).toBe('2026-11-14T09:00:00.000Z');
    expect(parsed.apps).toHaveLength(1);
    expect(parsed.droppedScopes).toEqual([]);
  });

  it.each([
    ['another version', body({ version: 2, issued_at: NOW, apps: [] })],
    ['no issued_at', body({ version: 1, apps: [] })],
    ['a bad slug', list([entry({ slug: 'Not A Slug' })])],
    ['a duplicate slug', list([entry(), entry()])],
    ['an unknown status', list([entry({ status: 'draft' })])],
    ['a malformed field', list([entry({ on_sale: 'yes' })])],
    [
      'a malformed launch_includes_manage',
      list([entry({ launch_includes_manage: 1 })]),
    ],
    ['invalid JSON', Buffer.from('{')],
  ])('rejects a list with %s', (_, bytes) => {
    expect(() => parseAppList(bytes)).toThrow(AppListError);
  });

  it('leaves out scopes this instance cannot grant, and says so', () => {
    const parsed = parseAppList(
      list([
        entry({
          scopes_requested: ['accounts:read', 'future:thing', 'apps:launch'],
        }),
      ]),
    );
    expect(parsed.apps[0].scopes_requested).toEqual(['accounts:read']);
    expect(parsed.droppedScopes).toEqual([
      { slug: 'pine', scopes: ['future:thing', 'apps:launch'] },
    ]);
  });
});

describe('planAppListSync', () => {
  const apps = (...entries: any[]) => parseAppList(list(entries)).apps;

  it('takes over a local row by slug, keeping its id', () => {
    const plan = planAppListSync([row()], apps(entry()), NOW);
    expect(plan.upserts).toHaveLength(1);
    expect(plan.upserts[0].existingId).toBe(7);
    expect(plan.upserts[0].fields).toMatchObject({
      source: AppSource.AppList,
      status: AppStatus.Published,
      onSale: true,
    });
    // Already published: the first publication date is kept.
    expect(plan.upserts[0].fields.publishedAt).toBeUndefined();
  });

  it('inserts an app it has not seen', () => {
    const plan = planAppListSync([], apps(entry({ slug: 'teak' })), NOW);
    expect(plan.upserts[0].existingId).toBeUndefined();
    expect(plan.upserts[0].fields).toMatchObject({
      slug: 'teak',
      publishedAt: NOW,
    });
  });

  it('keeps a field the listing leaves out', () => {
    const plan = planAppListSync([row()], apps(entry()), NOW);
    expect('launchUrl' in plan.upserts[0].fields).toBe(false);
    expect('launchIncludesManage' in plan.upserts[0].fields).toBe(false);
  });

  it('copies launch_includes_manage when the listing carries it', () => {
    const plan = planAppListSync(
      [row()],
      apps(entry({ launch_includes_manage: true })),
      NOW,
    );
    expect(plan.upserts[0].fields.launchIncludesManage).toBe(true);
  });

  it('marks a suspended listing for revocation', () => {
    const plan = planAppListSync(
      [row()],
      apps(entry({ status: 'suspended' })),
      NOW,
    );
    expect(plan.upserts[0].fields.status).toBe(AppStatus.Suspended);
    expect(plan.upserts[0].revokeInstallations).toBe(true);
  });

  it('unlists an app-list row the list dropped, but not a local or suspended one', () => {
    const plan = planAppListSync(
      [
        row({ id: 1, slug: 'dropped', source: AppSource.AppList }),
        row({ id: 2, slug: 'local-only', source: AppSource.Local }),
        row({
          id: 3,
          slug: 'was-suspended',
          source: AppSource.AppList,
          status: AppStatus.Suspended,
        }),
      ],
      [],
      NOW,
    );
    expect(plan.unlistIds).toEqual([1]);
  });

  it('narrows grants when the ceiling loses scopes, never when it grows', () => {
    const narrowed = planAppListSync(
      [row()],
      apps(entry({ scopes_requested: ['accounts:read'] })),
      NOW,
    );
    expect(narrowed.upserts[0].narrowScopesTo).toEqual(['accounts:read']);

    const widened = planAppListSync(
      [row()],
      apps(
        entry({
          scopes_requested: [
            'manual_journals:write',
            'accounts:read',
            'accounts:write',
          ],
        }),
      ),
      NOW,
    );
    expect(widened.upserts[0].narrowScopesTo).toBeNull();
  });

  it('reports an install url change', () => {
    const plan = planAppListSync(
      [row()],
      apps(entry({ install_url: 'https://new.example.com/key' })),
      NOW,
    );
    expect(plan.upserts[0].installUrlChanged).toEqual({
      from: 'https://pine.example.com/key',
      to: 'https://new.example.com/key',
    });
  });
});
