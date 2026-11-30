import { AppInstallationTransformer } from './AppInstallation.transformer';

/**
 * The `build` object the installed apps screen reads.
 *
 * Worth its own tests because it is the one part of this feature with logic
 * rather than plumbing: whether an app has ever reported, and turning whatever
 * the driver hands back for a datetime into one shape.
 */
describe('AppInstallationTransformer.build', () => {
  const transformer = new AppInstallationTransformer();
  const build = (installation: Record<string, unknown>) =>
    transformer.build(installation as never);

  const reported = {
    reportedVersion: '0.1.0',
    reportedCommit: '9536f03',
    reportedBuiltAt: new Date('2026-09-02T15:32:10.487Z'),
    reportedEnvironment: 'staging',
    buildReportedAt: new Date('2026-09-03T08:00:00.000Z'),
  };

  it('states everything the app reported', () => {
    expect(build(reported)).toEqual({
      version: '0.1.0',
      commit: '9536f03',
      builtAt: '2026-09-02T15:32:10.487Z',
      environment: 'staging',
      reportedAt: '2026-09-03T08:00:00.000Z',
    });
  });

  /*
   * Null, not an object of empty strings. "Never reported" and "reported
   * nothing" are different facts and a screen should not have to inspect five
   * fields to tell them apart.
   */
  it('is null for an app that has never reported', () => {
    expect(build({})).toBeNull();
    expect(build({ buildReportedAt: new Date() })).toBeNull();
  });

  it('keeps the fields the app could not derive as null, not absent', () => {
    expect(build({ reportedVersion: '0.1.0' })).toEqual({
      version: '0.1.0',
      commit: null,
      builtAt: null,
      environment: null,
      reportedAt: null,
    });
  });

  /*
   * When the build was made and when we last heard are different questions.
   * A build compiled in March and last heard from in March is abandoned; one
   * compiled in March and reporting today is merely stable.
   */
  it('distinguishes when the build was made from when it was last reported', () => {
    const result = build(reported);

    expect(result?.builtAt).toEqual('2026-09-02T15:32:10.487Z');
    expect(result?.reportedAt).toEqual('2026-09-03T08:00:00.000Z');
    expect(result?.builtAt).not.toEqual(result?.reportedAt);
  });

  /*
   * A MySQL datetime string carries no zone. Handing it to `new Date` would
   * read it in the server's local zone and silently move the timestamp by the
   * offset, so it is read as UTC explicitly.
   */
  it('reads a zoneless datetime string as UTC, not as local time', () => {
    expect(
      build({ ...reported, reportedBuiltAt: '2026-09-02 15:32:10' })?.builtAt,
    ).toEqual('2026-09-02T15:32:10.000Z');
  });

  it('refuses a timestamp it cannot read rather than guessing at one', () => {
    expect(
      build({ ...reported, reportedBuiltAt: 'last Tuesday' })?.builtAt,
    ).toBeNull();
  });
});

describe('AppInstallationTransformer.pendingScopes', () => {
  const transformer = new AppInstallationTransformer();
  const pending = (
    requested: string[],
    granted: string[],
    offered: string[] | null = null,
  ) =>
    transformer
      .pendingScopes({
        scopesGranted: granted,
        scopesOffered: offered,
        app: { scopesRequested: requested },
      } as never)
      .map((descriptor) => descriptor.scope);

  it('is empty while the grant covers the listing', () => {
    expect(pending(['invoices:read'], ['invoices:read'])).toEqual([]);
  });

  it('lists what a wider listing asks for beyond the grant, labelled', () => {
    expect(pending(['invoices:read', 'bills:read'], ['invoices:read'])).toEqual(
      ['bills:read'],
    );
    const [descriptor] = transformer.pendingScopes({
      scopesGranted: [],
      app: { scopesRequested: ['invoices:read'] },
    } as never);
    expect(descriptor.label).not.toBe('invoices:read');
  });

  it('leaves out scopes this instance cannot grant', () => {
    expect(pending(['invoices:read', 'made:up', 'apps:launch'], [])).toEqual([
      'invoices:read',
    ]);
  });

  it('never offers again a scope declined at install', () => {
    expect(
      pending(
        ['invoices:read', 'bills:read'],
        ['invoices:read'],
        ['invoices:read', 'bills:read'],
      ),
    ).toEqual([]);
    expect(
      pending(
        ['invoices:read', 'bills:read', 'items:read'],
        ['invoices:read'],
        ['invoices:read', 'bills:read'],
      ),
    ).toEqual(['items:read']);
  });
});
