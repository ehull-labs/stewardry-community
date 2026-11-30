import { existsSync, readFileSync } from 'fs';
import { join, resolve } from 'path';

/**
 * Guards how the server finds its .env.
 *
 * ConfigModule resolves envFilePath against the process working directory, and
 * that directory differs by entry point: `nest start` and the nest-commander
 * CLI both run from packages/server, while the documented setup puts .env at
 * the monorepo root. When only '.env' was listed, the CLI quietly found no file
 * and fell back to defaults — so DB_PORT=3307 was ignored and it tried 3306.
 * A wrong port is a confusing way to discover a config file was never read.
 */
describe('the server env file path', () => {
  const appModule = readFileSync(join(__dirname, 'App.module.ts'), 'utf8');

  it('looks for .env in the package and at the monorepo root', () => {
    const match = /envFilePath:\s*(\[[^\]]*\]|'[^']*')/.exec(appModule);
    expect(match).not.toBeNull();

    const configured = match![1];
    expect(configured).toContain("'.env'");
    // Without this second entry the CLI cannot see the root file at all.
    expect(configured).toContain("'../../.env'");
  });

  it("'../../.env' from packages/server is the monorepo root", () => {
    // The relative path is only correct while this package sits two levels
    // below the root. If the layout moves, this fails rather than silently
    // pointing somewhere that does not exist.
    const packageRoot = resolve(__dirname, '../../..');
    expect(existsSync(join(packageRoot, 'package.json'))).toBe(true);

    const monorepoRoot = resolve(packageRoot, '../..');
    expect(existsSync(join(monorepoRoot, 'pnpm-workspace.yaml'))).toBe(true);
    expect(resolve(packageRoot, '../../.env')).toBe(join(monorepoRoot, '.env'));
  });
});
