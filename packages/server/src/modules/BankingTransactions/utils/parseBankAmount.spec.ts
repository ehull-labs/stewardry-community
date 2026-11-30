import { parseBankAmount } from './parseBankAmount';

/**
 * UK bank CSV exports write money in many shapes. The importer must read all
 * of them as the same number so the Paid in / Paid out columns derive the
 * right signed amount.
 */
describe('parseBankAmount', () => {
  it.each([
    ['1234.56', 1234.56],
    ['£1,234.56', 1234.56],
    ['-£1,234.56', -1234.56],
    ['£-12.50', -12.5],
    ['(12.50)', -12.5],
    ['12.50 CR', 12.5],
    ['12.50 DR', -12.5],
    ['12.50CR', 12.5],
    [' 1 234,56', 1234.56],
    ['1.234,56', 1234.56],
    ['1,234', 1234],
    ['0', 0],
    ['-0.01', -0.01],
    ['+45.00', 45],
  ])('parses %p as %p', (input, expected) => {
    expect(parseBankAmount(input)).toBe(expected);
  });

  it('passes numbers through unchanged', () => {
    expect(parseBankAmount(-99.5)).toBe(-99.5);
  });

  it('returns undefined for empty or missing values', () => {
    expect(parseBankAmount('')).toBeUndefined();
    expect(parseBankAmount('   ')).toBeUndefined();
    expect(parseBankAmount(undefined)).toBeUndefined();
    expect(parseBankAmount(null)).toBeUndefined();
  });

  it('returns NaN for text that is not a number', () => {
    expect(parseBankAmount('abc')).toBeNaN();
    expect(parseBankAmount('12.3.4')).toBeNaN();
  });
});
