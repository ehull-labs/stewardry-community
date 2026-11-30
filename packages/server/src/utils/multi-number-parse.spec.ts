import { multiNumberParse } from './multi-number-parse';

describe('multiNumberParse', () => {
  it.each([
    ['$5', 5],
    ['$50', 50],
    ['-$5', -5],
    ['$.50', 0.5],
    ['(5.00)', -5],
    ['5-', -5],
    ['1,234.56', 1234.56],
  ])('parses %p as %p', (value, expected) => {
    expect(multiNumberParse(value)).toBe(expected);
  });

  it('parses a mixed-separator value after normalization', () => {
    expect(multiNumberParse('1.234,56', ',')).toBe(1234.56);
  });

  it('uses the configured decimal separator for ambiguous single-separator values', () => {
    expect(multiNumberParse('1,234', ',')).toBe(1.234);
    expect(multiNumberParse('1,234')).toBe(1234);
  });

  it.each(['5DR', '5 CR', '$5DR', 'something5'])(
    'rejects an ambiguous or unexplained value %p',
    (value) => {
      expect(Number.isNaN(multiNumberParse(value))).toBe(true);
    },
  );
});
