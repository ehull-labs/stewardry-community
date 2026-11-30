import { describe, expect, it } from 'vitest';
import { asksForBusinessType } from '../businessTypePrompt';

describe('asksForBusinessType', () => {
  it('asks a GB organisation without a business type', () => {
    expect(
      asksForBusinessType({ location: 'GB', businessType: null }, true),
    ).toBe(true);
  });

  it('asks when the business type is missing altogether', () => {
    expect(asksForBusinessType({ location: 'GB' }, true)).toBe(true);
  });

  it.each(['sole_trader', 'partnership', 'limited_company', 'llp'])(
    'never asks a GB organisation that is already a %s',
    (businessType) => {
      expect(asksForBusinessType({ location: 'GB', businessType }, true)).toBe(
        false,
      );
    },
  );

  it.each(['US', 'IE', null])(
    'never asks an organisation located in %s',
    (location) => {
      expect(asksForBusinessType({ location, businessType: null }, true)).toBe(
        false,
      );
    },
  );

  it('does not ask someone who cannot change the organisation details', () => {
    expect(
      asksForBusinessType({ location: 'GB', businessType: null }, false),
    ).toBe(false);
  });

  it('does not ask before the organisation has loaded', () => {
    expect(asksForBusinessType(undefined, true)).toBe(false);
  });
});
