import {
  initSentryFromEnv,
  isPermittedSentryDsn,
  scrubBreadcrumb,
  stripRequestData,
} from './instrument';

describe('Sentry bootstrap', () => {
  const original = { ...process.env };
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.resetModules();
    warnSpy = jest.spyOn(console, 'warn').mockImplementation();
  });

  afterEach(() => {
    process.env = { ...original };
    warnSpy.mockRestore();
  });

  it('allows EU-region Sentry DSNs and refuses the rest', () => {
    expect(
      isPermittedSentryDsn('https://public@example.ingest.de.sentry.io/123'),
    ).toBe(true);
    expect(isPermittedSentryDsn('https://public@de.sentry.io/123')).toBe(true);

    expect(
      isPermittedSentryDsn('https://public@example.ingest.sentry.io/123'),
    ).toBe(false);
    expect(isPermittedSentryDsn('not a url')).toBe(false);
  });

  it('allows a self-hosted host once it is named', () => {
    const dsn = 'https://public@sentry.internal.example/1';

    // Unnamed, it is refused like any other non-EU host — which is what made
    // the guard reject a GlitchTip on our own hardware before this existed.
    expect(isPermittedSentryDsn(dsn)).toBe(false);
    expect(isPermittedSentryDsn(dsn, 'sentry.internal.example')).toBe(true);
    expect(isPermittedSentryDsn(dsn, '  SENTRY.Internal.Example  ')).toBe(true);
  });

  it('does not let a named self-hosted host wave through a different one', () => {
    // The mistake this catches is a US DSN pasted over a working self-hosted
    // one, leaving the host variable behind. Matching is exact, not a suffix,
    // so "evil-sentry.internal.example" is not "sentry.internal.example".
    expect(
      isPermittedSentryDsn(
        'https://public@o123.ingest.us.sentry.io/1',
        'sentry.internal.example',
      ),
    ).toBe(false);
    expect(
      isPermittedSentryDsn(
        'https://public@evil-sentry.internal.example/1',
        'sentry.internal.example',
      ),
    ).toBe(false);
  });

  it('refuses a self-hosted DSN when the host variable is blank', () => {
    process.env.SENTRY_DSN = 'https://public@sentry.internal.example/1';
    process.env.SENTRY_SELF_HOSTED_HOST = '';

    expect(initSentryFromEnv()).toBe(false);
    expect(warnSpy).toHaveBeenCalled();
  });

  it('does not initialise when the DSN is blank', () => {
    process.env.SENTRY_DSN = '';

    expect(initSentryFromEnv()).toBe(false);
  });

  it('drops request payloads and sensitive headers before sending', () => {
    const stripped = stripRequestData({
      type: undefined,
      request: {
        data: { password: 'secret' },
        cookies: { session: 'secret' },
        headers: {
          Authorization: 'Bearer token',
          Cookie: 'session=secret',
          'X-Api-Key': 'api-key',
          accept: 'application/json',
        },
      },
    });

    expect(stripped.request?.data).toBeUndefined();
    expect(stripped.request?.cookies).toBeUndefined();
    expect(stripped.request?.headers).toEqual({ accept: 'application/json' });
  });

  it('drops the session token, which the denylist did not name', () => {
    // The webapp sends the JWT as `x-access-token`
    // (webapp/src/services/axios.tsx). The original denylist covered
    // authorization, cookie and x-api-key, so every event would have carried a
    // live session token to Sentry.
    const stripped = stripRequestData({
      type: undefined,
      request: {
        headers: {
          'x-access-token': 'eyJhbGciOiJIUzM4NCJ9.live.token',
          accept: 'application/json',
        },
      },
    });

    expect(stripped.request?.headers).toEqual({ accept: 'application/json' });
  });

  it('keeps nothing it was not told to keep', () => {
    // The allowlist is the point: a header nobody anticipated is dropped
    // rather than transmitted.
    const stripped = stripRequestData({
      type: undefined,
      request: {
        headers: {
          'x-some-future-header': 'whatever this turns out to be',
          'organization-id': '405gzq1mtdgwry3',
          'user-agent': 'Mozilla/5.0',
        },
      },
    });

    expect(stripped.request?.headers).toEqual({ 'user-agent': 'Mozilla/5.0' });
  });

  it('drops the query string, where filters and search terms live', () => {
    const stripped = stripRequestData({
      type: undefined,
      request: { query_string: 'search=Acme%20Ltd&filter=owes' },
    });

    expect(stripped.request?.query_string).toBeUndefined();
  });

  it('drops console breadcrumbs', () => {
    // The server prints customer item names and costs per row of a financial
    // report; those become breadcrumbs on every event from that request.
    expect(
      scrubBreadcrumb({
        category: 'console',
        message: "{ name: 'Acme Ltd invoice', cost: 1200 } node",
      }),
    ).toBeNull();
  });

  it('keeps other breadcrumbs, minus any query string', () => {
    const crumb = scrubBreadcrumb({
      category: 'http',
      data: {
        url: 'https://api.example/companies?q=Acme+Ltd',
        status_code: 500,
      },
    });

    expect(crumb?.data?.url).toBe('https://api.example/companies');
    expect(crumb?.data?.status_code).toBe(500);
  });
});
