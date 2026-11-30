import { parseBankDate } from './parseBankDate';

/**
 * The generic import validator only accepts YYYY-MM-DD. UK statements come
 * in day-first formats, and xlsx uploads hand us Excel serial numbers, so
 * the bank importable normalises dates before validation.
 */
describe('parseBankDate', () => {
  it.each([
    ['2024-03-26', '2024-03-26'],
    ['26/03/2024', '2024-03-26'],
    ['26-03-2024', '2024-03-26'],
    ['26.03.2024', '2024-03-26'],
    ['26 Mar 2024', '2024-03-26'],
    ['26 March 2024', '2024-03-26'],
    ['26/03/24', '2024-03-26'],
    ['01/02/2024', '2024-02-01'],
    ['1/2/2024', '2024-02-01'],
    ['  26/03/2024  ', '2024-03-26'],
  ])('normalises %p to %p', (input, expected) => {
    expect(parseBankDate(input)).toBe(expected);
  });

  it('reads Excel serial numbers as dates', () => {
    expect(parseBankDate(45377)).toBe('2024-03-26');
    expect(parseBankDate('45377')).toBe('2024-03-26');
  });

  it('resolves ambiguous dates as day-first', () => {
    expect(parseBankDate('03/04/2024')).toBe('2024-04-03');
  });

  it('returns undefined for empty or missing values', () => {
    expect(parseBankDate('')).toBeUndefined();
    expect(parseBankDate(undefined)).toBeUndefined();
    expect(parseBankDate(null)).toBeUndefined();
  });

  it('leaves unparseable text unchanged so validation reports it', () => {
    expect(parseBankDate('yesterday')).toBe('yesterday');
    expect(parseBankDate('32/01/2024')).toBe('32/01/2024');
    expect(parseBankDate('2024-13-01')).toBe('2024-13-01');
  });
});
