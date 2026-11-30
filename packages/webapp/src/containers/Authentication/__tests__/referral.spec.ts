// @ts-nocheck
import { referralCodeFromSearch } from '../referral';

describe('referral code on the sign-up link', () => {
  it('reads the ref parameter', () => {
    expect(referralCodeFromSearch('?ref=friend-42')).toBe('friend-42');
    expect(referralCodeFromSearch('?utm_source=x&ref=%20abc%20')).toBe('abc');
  });

  it('is absent when the link carries none, or an empty one', () => {
    expect(referralCodeFromSearch('')).toBeUndefined();
    expect(referralCodeFromSearch('?ref=')).toBeUndefined();
    expect(referralCodeFromSearch('?other=1')).toBeUndefined();
  });

  it('is cut to the length the server accepts', () => {
    expect(referralCodeFromSearch(`?ref=${'a'.repeat(100)}`)).toHaveLength(64);
  });
});
