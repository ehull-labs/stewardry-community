import { describe, expect, it } from 'vitest';
import {
  asksForCompanyNumber,
  businessDetailsForBuild,
  businessDetailsForUpdate,
  isUtr,
  isUtrForUpdate,
  legalNameHintKey,
} from '../businessType';

describe('asksForCompanyNumber', () => {
  it.each(['limited_company', 'llp'])('asks a %s', (type) => {
    expect(asksForCompanyNumber(type)).toBe(true);
  });

  it.each(['sole_trader', 'partnership', '', null, undefined])(
    'does not ask %s',
    (type) => {
      expect(asksForCompanyNumber(type)).toBe(false);
    },
  );
});

describe('legalNameHintKey', () => {
  it('tells a sole trader or partnership to use the name HMRC knows', () => {
    expect(legalNameHintKey('GB', 'sole_trader')).toBe(
      'organization.legal_name.hint.hmrc',
    );
    expect(legalNameHintKey('GB', 'partnership')).toBe(
      'organization.legal_name.hint.hmrc',
    );
  });

  it('tells a company or LLP to match Companies House exactly', () => {
    expect(legalNameHintKey('GB', 'limited_company')).toBe(
      'organization.legal_name.hint.companies_house',
    );
    expect(legalNameHintKey('GB', 'llp')).toBe(
      'organization.legal_name.hint.companies_house',
    );
  });

  it('gives no hint before a business type is chosen or outside GB', () => {
    expect(legalNameHintKey('GB', '')).toBeNull();
    expect(legalNameHintKey('US', 'sole_trader')).toBeNull();
  });
});

describe('isUtr', () => {
  it.each(['1234567890', '12345 67890', ' 123 456 7890 ', '', null])(
    'accepts %s',
    (value) => {
      expect(isUtr(value)).toBe(true);
    },
  );

  it.each(['123456789', '12345678901', '12345ABCDE'])('rejects %s', (value) => {
    expect(isUtr(value)).toBe(false);
  });
});

describe('isUtrForUpdate', () => {
  it('accepts the stored UTR unchanged, whatever its format', () => {
    expect(isUtrForUpdate('UTR 12/345', 'UTR 12/345')).toBe(true);
  });

  it('rejects a changed UTR that is not 10 digits', () => {
    expect(isUtrForUpdate('UTR 12/346', 'UTR 12/345')).toBe(false);
    expect(isUtrForUpdate('12345', null)).toBe(false);
  });

  it('accepts a changed UTR of 10 digits', () => {
    expect(isUtrForUpdate('11111 22222', 'UTR 12/345')).toBe(true);
  });

  it('accepts a cleared UTR', () => {
    expect(isUtrForUpdate('', 'UTR 12/345')).toBe(true);
  });
});

describe('businessDetailsForBuild', () => {
  const base = {
    name: 'Jane Smith',
    location: 'GB',
    tradingName: 'Smith Plumbing',
    utr: '12345 67890',
    companyNumber: '13766118',
  };

  it('leaves out the company number for a sole trader', () => {
    expect(
      businessDetailsForBuild({ ...base, businessType: 'sole_trader' }),
    ).toEqual({
      name: 'Jane Smith',
      location: 'GB',
      businessType: 'sole_trader',
      tradingName: 'Smith Plumbing',
      utr: '1234567890',
    });
  });

  it('keeps the company number for a limited company', () => {
    expect(
      businessDetailsForBuild({ ...base, businessType: 'limited_company' }),
    ).toEqual({
      name: 'Jane Smith',
      location: 'GB',
      businessType: 'limited_company',
      tradingName: 'Smith Plumbing',
      utr: '1234567890',
      companyNumber: '13766118',
    });
  });

  it('sends nothing UK-only for an organisation outside GB', () => {
    expect(
      businessDetailsForBuild({
        ...base,
        location: 'US',
        businessType: 'sole_trader',
      }),
    ).toEqual({ name: 'Jane Smith', location: 'US' });
  });

  it('sends a blank trading name as none', () => {
    expect(
      businessDetailsForBuild({
        ...base,
        businessType: 'partnership',
        tradingName: '  ',
        utr: '',
      }),
    ).toEqual({
      name: 'Jane Smith',
      location: 'GB',
      businessType: 'partnership',
      tradingName: null,
      utr: null,
    });
  });
});

describe('businessDetailsForUpdate', () => {
  it('sends the business type and trading name for a GB organisation', () => {
    expect(
      businessDetailsForUpdate({
        location: 'GB',
        businessType: 'llp',
        tradingName: ' Budd and Todd ',
        utr: '',
        companyNumber: 'OC123456',
      }),
    ).toEqual({
      location: 'GB',
      businessType: 'llp',
      tradingName: 'Budd and Todd',
      utr: null,
      companyNumber: 'OC123456',
    });
  });

  it('sends no business type yet when none is chosen', () => {
    expect(
      businessDetailsForUpdate({ location: 'GB', businessType: '' }),
    ).toEqual({ location: 'GB', businessType: null, tradingName: null });
  });

  it('clears the business type for an organisation outside GB', () => {
    expect(
      businessDetailsForUpdate({
        location: 'FR',
        businessType: 'sole_trader',
        tradingName: 'Le Bistro',
      }),
    ).toEqual({ location: 'FR', businessType: null, tradingName: 'Le Bistro' });
  });
});
