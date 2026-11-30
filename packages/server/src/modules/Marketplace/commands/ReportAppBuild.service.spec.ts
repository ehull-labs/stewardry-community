import { ForbiddenException } from '@nestjs/common';
import { ReportAppBuildService } from './ReportAppBuild.service';

/**
 * That an app can only ever report against its own installation.
 *
 * The risk this covers is not a malformed payload — the DTO refuses those —
 * but a report reaching past the workspace it came from. The installation is
 * taken from the credential and there is no way to name one in the request, so
 * these tests hold the payload constant and vary only who is calling.
 */
describe('ReportAppBuildService', () => {
  const build = {
    version: '0.1.0',
    commit: '9536f03',
    builtAt: '2026-09-02T15:32:10.487Z',
    environment: 'staging',
  };

  /** Every installation written to, by id. */
  let writes: { id: number; values: Record<string, unknown> }[];

  const makeService = (options: {
    apiKeyId?: number;
    apiKey?: { appInstallationId?: number } | undefined;
    installation?: { id: number } | undefined;
  }) => {
    writes = [];

    const cls = { get: () => options.apiKeyId } as any;
    const apiKeyModel = {
      query: () => ({ findById: async () => options.apiKey }),
    } as any;
    /*
     * Objection's `findById` returns a builder that is both awaitable and
     * patchable, and the service uses it both ways — once to read the
     * installation back, once to write to it. A mock that only did one would
     * pass while testing nothing.
     */
    const installationModel = {
      query: () => ({
        findById: (id: number) => ({
          then: (resolve: (value: unknown) => void) =>
            resolve(
              id === options.installation?.id
                ? options.installation
                : undefined,
            ),
          patch: async (values: Record<string, unknown>) => {
            writes.push({ id, values });
          },
        }),
      }),
    } as any;

    return new ReportAppBuildService(cls, apiKeyModel, installationModel);
  };

  const installedApp = {
    apiKeyId: 7,
    apiKey: { appInstallationId: 12 },
    installation: { id: 12 },
  };

  it('records the build against the installation the credential belongs to', async () => {
    await makeService(installedApp).report(build);

    expect(writes).toHaveLength(1);
    expect(writes[0].id).toEqual(12);
    expect(writes[0].values).toMatchObject({
      reportedVersion: '0.1.0',
      reportedCommit: '9536f03',
      reportedEnvironment: 'staging',
    });
  });

  /*
   * The isolation property itself. Workspaces do not share this row, and the
   * only installation the endpoint can reach is the one that authenticated —
   * there is no target in the payload to disagree with the credential.
   */
  it('writes to exactly one installation, and only the caller’s own', async () => {
    // A payload doing its best to name somebody else's installation.
    await makeService(installedApp).report({
      ...build,
      installationId: 999,
      appId: 999,
      tenantId: 999,
    } as never);

    expect(writes.map((write) => write.id)).toEqual([12]);
  });

  it('stores when the platform heard, as well as when the build was made', async () => {
    await makeService(installedApp).report(build);

    expect((writes[0].values.reportedBuiltAt as Date).toISOString()).toEqual(
      '2026-09-02T15:32:10.487Z',
    );
    expect(writes[0].values.buildReportedAt).toBeInstanceOf(Date);
  });

  it('clears a field the app has stopped reporting rather than leaving it stale', async () => {
    await makeService(installedApp).report({ version: '0.2.0' });

    expect(writes[0].values).toMatchObject({
      reportedVersion: '0.2.0',
      reportedCommit: null,
      reportedBuiltAt: null,
      reportedEnvironment: null,
    });
  });

  it('refuses a caller with no api key at all', async () => {
    await expect(
      makeService({ apiKeyId: undefined }).report(build),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  /* A personal api key authenticates a person, not an installed app. */
  it('refuses an api key that belongs to no installation', async () => {
    await expect(
      makeService({ apiKeyId: 7, apiKey: {} }).report(build),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refuses when the installation behind the key has gone', async () => {
    await expect(
      makeService({
        apiKeyId: 7,
        apiKey: { appInstallationId: 12 },
        installation: undefined,
      }).report(build),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('writes nothing when the caller is refused', async () => {
    await makeService({ apiKeyId: undefined })
      .report(build)
      .catch(() => undefined);

    expect(writes).toEqual([]);
  });
});
