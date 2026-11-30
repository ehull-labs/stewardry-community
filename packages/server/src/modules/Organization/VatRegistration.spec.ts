import { isGbVatNumber, normaliseVatNumber } from './VatRegistration';

describe('normaliseVatNumber', () => {
  it('strips spaces and uppercases', () => {
    expect(normaliseVatNumber(' gb 123 4567 89 ')).toBe('GB123456789');
  });

  it('leaves blank input as null so a field can be cleared', () => {
    expect(normaliseVatNumber('')).toBeNull();
    expect(normaliseVatNumber('   ')).toBeNull();
    expect(normaliseVatNumber(null)).toBeNull();
  });
});

describe('isGbVatNumber', () => {
  it.each(['GB123456789', '123456789', 'GB123456789012', 'GBGD123', 'GBHA599'])(
    'accepts %s',
    (value) => {
      expect(isGbVatNumber(value)).toBe(true);
    },
  );

  it.each([
    'GB12345678',
    'GB1234567890',
    'FR123456789',
    'GBXX123',
    'GBGD1234',
    'G123456789',
  ])('rejects %s', (value) => {
    expect(isGbVatNumber(value)).toBe(false);
  });
});
