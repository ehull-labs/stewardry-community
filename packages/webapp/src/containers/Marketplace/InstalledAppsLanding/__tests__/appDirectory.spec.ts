// @ts-nocheck
import { buildAppDirectory, filterAppDirectory } from '../appDirectory';
import type {
  AppInstallation,
  MarketplaceApp,
} from '@/hooks/query/marketplace';

const app = (
  id: number,
  name: string,
  extra: Partial<MarketplaceApp> = {},
): MarketplaceApp => ({
  id,
  slug: name.toLowerCase().replace(/\s+/g, '-'),
  name,
  publisherName: 'eHull Labs',
  scopesRequested: [],
  scopes: [],
  status: 'published',
  isPublished: true,
  ...extra,
});

const installed = (
  id: number,
  of: MarketplaceApp,
  extra: Partial<AppInstallation> = {},
): AppInstallation => ({
  id,
  appId: of.id,
  scopesGranted: [],
  scopes: [],
  status: 'active',
  isActive: true,
  app: of,
  ...extra,
});

const canOpen = (a: { launchUrl?: string | null } | undefined) =>
  Boolean(a?.launchUrl);

describe('buildAppDirectory', () => {
  const pine = app(1, 'Pine', { launchUrl: 'https://pine.example/' });
  const teak = app(2, 'Teak for Stripe');
  const cedar = app(3, 'Cedar and accounts', {
    launchUrl: 'https://cedar.example/',
  });

  it('lists the apps the organisation has first, then the rest, by name', () => {
    const directory = buildAppDirectory(
      [teak, pine, cedar],
      [installed(10, pine), installed(11, cedar)],
      canOpen,
    );
    expect(directory.map((e) => e.app.name)).toEqual([
      'Cedar and accounts',
      'Pine',
      'Teak for Stripe',
    ]);
  });

  it('offers Open on an installed app that has somewhere to open', () => {
    const [entry] = buildAppDirectory([pine], [installed(10, pine)], canOpen);
    expect(entry.action).toBe('open');
    expect(entry.installation?.id).toBe(10);
  });

  it('offers nothing to open on an installed app with no interface', () => {
    const [entry] = buildAppDirectory([teak], [installed(10, teak)], canOpen);
    expect(entry.action).toBe('none');
  });

  it('offers Install on an app the organisation does not have', () => {
    const [entry] = buildAppDirectory([teak], [], canOpen);
    expect(entry.action).toBe('install');
    expect(entry.installation).toBeUndefined();
  });

  it('does not offer Install on an app that is off sale', () => {
    const [entry] = buildAppDirectory(
      [app(4, 'Retired', { onSale: false })],
      [],
      canOpen,
    );
    expect(entry.action).toBe('unavailable');
  });

  it('keeps an installed app the directory no longer lists, so it can be removed', () => {
    const withdrawn = app(5, 'Withdrawn', { launchUrl: 'https://w.example/' });
    const directory = buildAppDirectory(
      [],
      [installed(12, withdrawn)],
      canOpen,
    );
    expect(directory).toHaveLength(1);
    expect(directory[0]).toMatchObject({ action: 'open', app: { id: 5 } });
  });

  it('ignores installations that have been removed', () => {
    const [entry] = buildAppDirectory(
      [pine],
      [installed(10, pine, { isActive: false, status: 'uninstalled' })],
      canOpen,
    );
    expect(entry.action).toBe('install');
  });

  it('opens with the installed copy of the app, which carries its launch address', () => {
    // The directory listing may leave launchUrl out; the installation has it.
    const listed = app(1, 'Pine');
    const [entry] = buildAppDirectory([listed], [installed(10, pine)], canOpen);
    expect(entry.action).toBe('open');
  });
});

describe('filterAppDirectory', () => {
  const directory = buildAppDirectory(
    [app(1, 'Pine'), app(2, 'Teak for Stripe', { publisherName: 'Acme' })],
    [],
    canOpen,
  );

  it('matches the name or the publisher, ignoring case', () => {
    expect(filterAppDirectory(directory, 'PIN').map((e) => e.app.name)).toEqual(
      ['Pine'],
    );
    expect(
      filterAppDirectory(directory, 'acme').map((e) => e.app.name),
    ).toEqual(['Teak for Stripe']);
  });

  it('returns everything for a blank search', () => {
    expect(filterAppDirectory(directory, '  ')).toHaveLength(2);
  });
});
