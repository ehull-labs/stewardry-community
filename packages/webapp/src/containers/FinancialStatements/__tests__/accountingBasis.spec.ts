import { describe, expect, it } from 'vitest';
import {
  DEFAULT_REPORT_BASIS,
  getSelectedReportBasis,
  parseAccountingBasis,
} from '../accountingBasis';

describe('report accounting basis', () => {
  it('leaves the default to the organisation', () => {
    expect(DEFAULT_REPORT_BASIS).toBeUndefined();
  });

  it('shows the organisation basis until the reader picks one', () => {
    expect(getSelectedReportBasis(undefined, 'cash')).toBe('cash');
    expect(getSelectedReportBasis(undefined, 'accrual')).toBe('accrual');
  });

  it('shows the basis the reader picked', () => {
    expect(getSelectedReportBasis('accrual', 'cash')).toBe('accrual');
    expect(getSelectedReportBasis('cash', 'accrual')).toBe('cash');
  });

  it('falls back to accrual without a setting', () => {
    expect(getSelectedReportBasis(undefined, undefined)).toBe('accrual');
    expect(parseAccountingBasis('weekly')).toBeUndefined();
  });
});
