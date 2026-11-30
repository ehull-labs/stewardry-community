import { OrganizationCompanyProfile } from '@/modules/System/models/OrganizationCompanyProfileModel';
import { normaliseCompanyNumber } from './commands/VerifyCompanyProfile.service';

/**
 * The record's contract, which is the whole point of the layer: what the
 * register said and what a person typed stay distinguishable, and there is
 * exactly one rule for combining them.
 */
// Loosely typed on purpose: Partial<> over an Objection model sends the
// compiler into an unbounded instantiation, and the shape here is fixed by
// the assertions below anyway.
const record = (attrs: Record<string, any>) =>
  Object.assign(new OrganizationCompanyProfile(), {
    companyNumber: '13766118',
    companyName: 'BUDD AND TODD LTD',
    companyStatus: 'active',
    source: 'companies_house',
    ...attrs,
  }) as OrganizationCompanyProfile;

describe('the stored company record', () => {
  it('serves the register values when nothing has been overridden', () => {
    const it_ = record({ overrides: null });

    expect(it_.effective.companyName).toBe('BUDD AND TODD LTD');
    expect(it_.overriddenFields).toEqual([]);
  });

  it('lets an override win, without losing what the register said', () => {
    const it_ = record({ overrides: { companyName: 'Budd & Todd' } });

    expect(it_.effective.companyName).toBe('Budd & Todd');
    // The verified value is still there to be compared against.
    expect(it_.verifiedValues.companyName).toBe('BUDD AND TODD LTD');
    expect(it_.overriddenFields).toEqual(['companyName']);
  });

  it('overrides only the fields named, leaving the rest verified', () => {
    const it_ = record({
      registeredOffice: '1 High Street, Hull',
      overrides: { companyName: 'Budd & Todd' },
    });

    expect(it_.effective.registeredOffice).toBe('1 High Street, Hull');
    expect(it_.overriddenFields).not.toContain('registeredOffice');
  });

  it('reports an empty override set rather than undefined', () => {
    expect(record({ overrides: {} }).overriddenFields).toEqual([]);
  });
});

describe('company number normalisation', () => {
  it('accepts the untidy forms people actually paste', () => {
    expect(normaliseCompanyNumber(' 13766118 ')).toBe('13766118');
    expect(normaliseCompanyNumber('1376 6118')).toBe('13766118');
  });

  it('pads a short all-numeric number back to eight', () => {
    // Companies House drops leading zeros in print; the register wants them.
    expect(normaliseCompanyNumber('123456')).toBe('00123456');
  });

  it('upper-cases the prefixed forms and does not pad them', () => {
    expect(normaliseCompanyNumber('sc123456')).toBe('SC123456');
    expect(normaliseCompanyNumber('ni061234')).toBe('NI061234');
  });

  it('refuses an empty number rather than asking the register for nothing', () => {
    expect(() => normaliseCompanyNumber('   ')).toThrow();
  });
});
