import { describe, expect, it } from 'vitest';
import {
  formatSortCode,
  isPaymentDetailsFilled,
  normaliseAccountNumber,
  normaliseSortCode,
  resolvePaymentDetails,
} from '../paymentDetails';

const filled = {
  accountName: 'Smith Plumbing',
  sortCode: '123456',
  accountNumber: '12345678',
  reference: '',
};

describe('payment details', () => {
  it('shows a sort code as 00-00-00', () => {
    expect(formatSortCode('123456')).toBe('12-34-56');
    expect(formatSortCode('12-34-56')).toBe('12-34-56');
    expect(formatSortCode('')).toBe('');
  });

  it('saves a sort code and account number as their digits', () => {
    expect(normaliseSortCode(' 12-34 56 ')).toBe('123456');
    expect(normaliseAccountNumber('1234 5678')).toBe('12345678');
  });

  it('are filled in once the name, sort code and account number are', () => {
    expect(isPaymentDetailsFilled(filled)).toBe(true);
    expect(isPaymentDetailsFilled({ ...filled, accountNumber: '' })).toBe(
      false,
    );
    expect(isPaymentDetailsFilled(null)).toBe(false);
  });

  it('quote the invoice number unless a reference is set', () => {
    expect(resolvePaymentDetails(filled, 'INV-0042')?.reference).toBe(
      'INV-0042',
    );
    expect(
      resolvePaymentDetails({ ...filled, reference: 'SMITH' }, 'INV-0042')
        ?.reference,
    ).toBe('SMITH');
  });

  it('print nothing until filled in', () => {
    expect(resolvePaymentDetails({}, 'INV-0042')).toBeNull();
  });
});
