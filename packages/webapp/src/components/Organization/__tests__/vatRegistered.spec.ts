import { describe, expect, it } from 'vitest';
import { businessDetailsForBuild } from '../businessType';
import { showsVat } from '../vatRegistered';

describe('showsVat', () => {
  it('shows VAT to a GB business that is VAT registered', () => {
    expect(showsVat({ location: 'GB', vatRegistered: true })).toBe(true);
  });

  it('hides VAT from a GB business that is not VAT registered', () => {
    expect(showsVat({ location: 'GB', vatRegistered: false })).toBe(false);
  });

  it('keeps tax for an organisation outside GB, which has no VAT registered', () => {
    expect(showsVat({ location: 'US', vatRegistered: false })).toBe(true);
  });

  it('shows VAT while the organisation is still loading', () => {
    expect(showsVat(undefined)).toBe(true);
  });
});

describe('businessDetailsForBuild and VAT registered', () => {
  it('sends VAT registered for a GB business', () => {
    expect(
      businessDetailsForBuild({
        name: 'Jane Smith',
        location: 'GB',
        businessType: 'sole_trader',
        vatRegistered: true,
      }),
    ).toMatchObject({ vatRegistered: true });
  });

  it('sends no VAT details for a GB business that is not VAT registered', () => {
    expect(
      businessDetailsForBuild({
        name: 'Jane Smith',
        location: 'GB',
        businessType: 'sole_trader',
        vatRegistered: false,
        vatNumber: 'GB123456789',
        vatScheme: 'standard',
        vatQuarterPattern: 'monthly',
      }),
    ).toEqual({
      name: 'Jane Smith',
      location: 'GB',
      businessType: 'sole_trader',
      vatRegistered: false,
      tradingName: null,
      utr: null,
    });
  });

  it('sends no VAT registered outside GB', () => {
    expect(
      businessDetailsForBuild({
        name: 'Jane Smith',
        location: 'US',
        vatRegistered: true,
      }),
    ).not.toHaveProperty('vatRegistered');
  });
});
