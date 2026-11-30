import { assertJwtSecret } from './jwt-secret';

describe('assertJwtSecret', () => {
  const strong = 'x'.repeat(48);

  it('refuses a missing secret in every environment', () => {
    expect(() => assertJwtSecret(undefined, 'development')).toThrow(
      /APP_JWT_SECRET is not configured/,
    );
    expect(() => assertJwtSecret('', 'production')).toThrow(
      /APP_JWT_SECRET is not configured/,
    );
  });

  it('refuses the old sample value and short secrets in production', () => {
    expect(() => assertJwtSecret('123123', 'production')).toThrow(/too weak/);
    expect(() => assertJwtSecret('x'.repeat(31), 'production')).toThrow(
      /too weak/,
    );
  });

  it('accepts a strong secret in production', () => {
    expect(assertJwtSecret(strong, 'production')).toBe(strong);
  });

  it('lets local development keep a short secret', () => {
    expect(assertJwtSecret('123123', 'development')).toBe('123123');
  });
});
