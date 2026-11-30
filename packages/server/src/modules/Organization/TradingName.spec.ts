import { nameTradingAs } from './TradingName';
import { TenantMetadata } from '../System/models/TenantMetadataModel';

describe('nameTradingAs', () => {
  it('writes the legal name, trading as the trading name', () => {
    expect(nameTradingAs('Jane Smith', 'Smith Plumbing')).toBe(
      'Jane Smith trading as Smith Plumbing',
    );
  });

  it('is the legal name alone without a trading name', () => {
    expect(nameTradingAs('Budd and Todd Ltd', null)).toBe('Budd and Todd Ltd');
    expect(nameTradingAs('Budd and Todd Ltd', undefined)).toBe(
      'Budd and Todd Ltd',
    );
    expect(nameTradingAs('Budd and Todd Ltd', '   ')).toBe('Budd and Todd Ltd');
  });

  it('leaves off a trading name that is the legal name', () => {
    expect(nameTradingAs('Smith Plumbing', 'smith plumbing')).toBe(
      'Smith Plumbing',
    );
  });

  it('trims both names', () => {
    expect(nameTradingAs(' Jane Smith ', ' Smith Plumbing ')).toBe(
      'Jane Smith trading as Smith Plumbing',
    );
  });
});

describe('the organisation on its documents', () => {
  const organisation = (attrs: Record<string, unknown>) =>
    Object.assign(new TenantMetadata(), {
      name: 'Jane Smith',
      location: 'GB',
      address: { address1: '1 High Street', city: 'Hull' },
      ...attrs,
    });

  it('is named "legal name trading as trading name"', () => {
    const org = organisation({ tradingName: 'Smith Plumbing' });
    expect(org.documentName).toBe('Jane Smith trading as Smith Plumbing');
    expect(org.addressTextFormatted).toContain(
      'Jane Smith trading as Smith Plumbing',
    );
  });

  it.each([
    [true, 'GB123456789', true],
    [false, 'GB123456789', false],
    [true, null, false],
    [false, null, false],
  ])(
    'VAT registered %s with VAT number %s prints the VAT number: %s',
    (vatRegistered, vatNumber, printed) => {
      const text = organisation({
        vatRegistered,
        vatNumber,
      }).addressTextFormatted;
      expect(text.includes('VAT reg. no.')).toBe(printed);
    },
  );
});
