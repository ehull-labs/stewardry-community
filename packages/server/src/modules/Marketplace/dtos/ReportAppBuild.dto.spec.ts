import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ReportAppBuildDto } from './ReportAppBuild.dto';

const failures = (payload: Record<string, unknown>): string[] =>
  validateSync(plainToInstance(ReportAppBuildDto, payload)).map(
    (error) => error.property,
  );

/**
 * That the shape of a build report is what keeps it non-sensitive.
 *
 * These columns are rendered to operators, and the platform cannot audit every
 * publisher's care. So rather than trusting apps to send nothing awkward, each
 * field is constrained to the characters its kind of value actually uses — a
 * URL, a path, a hostname or a token simply does not fit.
 */
describe('ReportAppBuildDto', () => {
  it('accepts an ordinary build report', () => {
    expect(
      failures({
        version: '0.1.0',
        commit: '9536f03',
        builtAt: '2026-09-02T15:32:10.487Z',
        environment: 'staging',
      }),
    ).toEqual([]);
  });

  it('accepts a report of nothing but a version', () => {
    expect(failures({ version: '1.4.0' })).toEqual([]);
  });

  it('requires a version', () => {
    expect(failures({ commit: '9536f03' })).toContain('version');
  });

  it('refuses a URL in place of a version', () => {
    expect(failures({ version: 'https://internal.example/build' })).toContain(
      'version',
    );
  });

  it('refuses a filesystem path in place of a version', () => {
    expect(
      failures({ version: '/opt/acme-timesheets/releases/abc' }),
    ).toContain('version');
  });

  it('refuses a credential smuggled into the environment', () => {
    expect(
      failures({ version: '0.1.0', environment: 'Bearer sk_live_abc123' }),
    ).toContain('environment');
  });

  it('refuses a commit that is not a commit', () => {
    expect(failures({ version: '0.1.0', commit: 'main' })).toContain('commit');
    expect(failures({ version: '0.1.0', commit: 'zzzzzzz' })).toContain(
      'commit',
    );
  });

  it('accepts a commit at either end of the length it may be', () => {
    expect(failures({ version: '0.1.0', commit: '9536f03' })).toEqual([]);
    expect(failures({ version: '0.1.0', commit: 'a'.repeat(40) })).toEqual([]);
  });

  it('refuses a build time that is not a date', () => {
    expect(failures({ version: '0.1.0', builtAt: 'yesterday' })).toContain(
      'builtAt',
    );
  });

  it('refuses a version longer than the column holds', () => {
    expect(failures({ version: '1'.repeat(65) })).toContain('version');
  });
});
