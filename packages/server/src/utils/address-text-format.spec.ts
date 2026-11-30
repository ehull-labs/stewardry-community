import {
  defaultOrganizationAddressFormat,
  organizationAddressTextFormat,
} from './address-text-format';

describe('organisation address on documents', () => {
  const base = {
    organizationName: 'Budd and Todd Ltd',
    address1: '1 High Street',
    city: 'Hull',
    postalCode: 'HU1 1AA',
    country: 'United Kingdom',
  };
  const format = (args: Record<string, unknown>) =>
    organizationAddressTextFormat(defaultOrganizationAddressFormat, {
      ...base,
      ...args,
    });

  describe('the VAT registration number', () => {
    it('prints while the business is VAT registered with a number stored', () => {
      expect(
        format({ vatRegistered: true, vatNumber: 'GB123456789' }),
      ).toContain('VAT reg. no. GB123456789');
    });

    it('does not print once the business is no longer registered, though the number is stored', () => {
      expect(
        format({ vatRegistered: false, vatNumber: 'GB123456789' }),
      ).not.toContain('VAT');
    });

    it('does not print for a registered business with no number yet', () => {
      expect(format({ vatRegistered: true, vatNumber: null })).not.toContain(
        'VAT',
      );
    });

    it('does not print for a business neither registered nor holding a number', () => {
      expect(format({})).not.toContain('VAT');
    });
  });

  describe('the business name', () => {
    it('prints "legal name trading as trading name" when there is a trading name', () => {
      const text = format({
        organizationName: 'Jane Smith',
        tradingName: 'Smith Plumbing',
      });
      expect(text).toContain(
        '<strong>Jane Smith trading as Smith Plumbing</strong>',
      );
    });

    it('prints the legal name alone without a trading name', () => {
      expect(format({ tradingName: null })).toContain(
        '<strong>Budd and Todd Ltd</strong>',
      );
      expect(format({ tradingName: '  ' })).not.toContain('trading as');
    });

    it('escapes a trading name holding markup', () => {
      const text = format({ tradingName: 'Smith <script>x</script>' });
      expect(text).not.toContain('<script>');
    });
  });
});
