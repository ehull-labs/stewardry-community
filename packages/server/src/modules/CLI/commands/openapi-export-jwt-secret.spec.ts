import { assertJwtSecret } from '@/modules/Auth/jwt-secret';
import { ensureExportJwtSecret } from './openapi-export-jwt-secret';

describe('ensureExportJwtSecret', () => {
  it('gives the export a secret the production guard accepts when none is set', () => {
    const env: NodeJS.ProcessEnv = {};
    ensureExportJwtSecret(env);
    expect(() =>
      assertJwtSecret(env.APP_JWT_SECRET, 'production'),
    ).not.toThrow();
  });

  it('makes a fresh secret each time, so none is ever shared', () => {
    const a: NodeJS.ProcessEnv = {};
    const b: NodeJS.ProcessEnv = {};
    ensureExportJwtSecret(a);
    ensureExportJwtSecret(b);
    expect(a.APP_JWT_SECRET).not.toBe(b.APP_JWT_SECRET);
  });

  it('keeps a secret that is already set', () => {
    const env: NodeJS.ProcessEnv = { APP_JWT_SECRET: 'already-set' };
    ensureExportJwtSecret(env);
    expect(env.APP_JWT_SECRET).toBe('already-set');
  });
});
