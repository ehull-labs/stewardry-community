import { describe, expect, it } from 'vitest';
import {
  isCashSaleCustomer,
  receiptCustomerIdToRequest,
  withoutCashSaleCustomer,
} from '../cashSale';

describe('isCashSaleCustomer', () => {
  it('is true only for the flagged customer', () => {
    expect(isCashSaleCustomer({ isCashSale: true })).toBe(true);
    expect(isCashSaleCustomer({ isCashSale: false })).toBe(false);
    expect(isCashSaleCustomer({})).toBe(false);
    expect(isCashSaleCustomer(null)).toBe(false);
  });
});

describe('withoutCashSaleCustomer', () => {
  it('leaves out the Cash sale customer and keeps the rest in order', () => {
    const customers = [
      { id: 1, isCashSale: false },
      { id: 2, isCashSale: true },
      { id: 3 },
    ];
    expect(withoutCashSaleCustomer(customers).map((c) => c.id)).toEqual([1, 3]);
  });
});

describe('receiptCustomerIdToRequest', () => {
  it('sends no customer for a blank field, so the receipt is a cash sale', () => {
    expect(receiptCustomerIdToRequest('')).toBeNull();
    expect(receiptCustomerIdToRequest(null)).toBeNull();
    expect(receiptCustomerIdToRequest(undefined)).toBeNull();
  });

  it('sends a chosen customer as a number', () => {
    expect(receiptCustomerIdToRequest('12')).toBe(12);
    expect(receiptCustomerIdToRequest(12)).toBe(12);
  });
});
