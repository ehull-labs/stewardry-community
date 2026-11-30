// @ts-nocheck
import { dateInputFormatter } from '../useDateInputFormatter';
vi.mock('@/hooks/query', () => ({
  useCurrentOrganizationMetadata: () => null,
}));

const ymd = (d: Date) =>
  `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

describe('dateInputFormatter', () => {
  it('reads a UK day-first date as day then month', () => {
    const { parseDate } = dateInputFormatter('DD/MM/yyyy');
    expect(ymd(parseDate('01/02/2026'))).toBe('2026-2-1');
  });

  it('reads a US month-first date as month then day', () => {
    const { parseDate } = dateInputFormatter('MM/DD/yyyy');
    expect(ymd(parseDate('01/02/2026'))).toBe('2026-1-2');
  });

  it('formats a date back in the organisation format', () => {
    const { formatDate, placeholder } = dateInputFormatter('DD/MM/yyyy');
    expect(formatDate(new Date(2026, 1, 1))).toBe('01/02/2026');
    expect(placeholder).toBe('DD/MM/yyyy');
  });

  it('falls back to the default format when none is set', () => {
    const { formatDate, placeholder } = dateInputFormatter(undefined);
    expect(placeholder).toBe('DD MMM YYYY');
    expect(formatDate(new Date(2026, 1, 1))).toBe('01 Feb 2026');
  });
});
