import { describe, expect, it } from 'vitest';
import { legacyQuotePathFor } from '../legacyQuoteRoutes';

describe('legacyQuotePathFor', () => {
  it.each([
    ['/estimates', '/quotes'],
    ['/estimates/', '/quotes/'],
    ['/estimates/new', '/quotes/new'],
    ['/estimates/import', '/quotes/import'],
    ['/estimates/42/edit', '/quotes/42/edit'],
    ['/preferences/estimates', '/preferences/quotes'],
  ])('sends %s to %s', (pathname, expected) => {
    expect(legacyQuotePathFor({ pathname })).toBe(expected);
  });

  it('keeps the query and the hash', () => {
    expect(
      legacyQuotePathFor({
        pathname: '/estimates/7/edit',
        search: '?customer_id=3',
        hash: '#lines',
      }),
    ).toBe('/quotes/7/edit?customer_id=3#lines');
  });

  it.each([
    '/quotes',
    '/quotes/42/edit',
    '/estimatesfoo',
    '/invoices/new',
    '/projects/1/estimates',
    '/preferences/invoices',
  ])('leaves %s alone', (pathname) => {
    expect(legacyQuotePathFor({ pathname })).toBeNull();
  });
});
