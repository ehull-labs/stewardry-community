// @ts-nocheck
import { getNextPageFromPagination } from '../infinite-pagination';

describe('getNextPageFromPagination', () => {
  it('returns the next page while more rows remain', () => {
    expect(
      getNextPageFromPagination({
        pagination: { total: 120, page: 1, pageSize: 50 },
      }),
    ).toBe(2);
    expect(
      getNextPageFromPagination({
        pagination: { total: 120, page: 2, pageSize: 50 },
      }),
    ).toBe(3);
  });

  it('stops on the last page', () => {
    expect(
      getNextPageFromPagination({
        pagination: { total: 120, page: 3, pageSize: 50 },
      }),
    ).toBeUndefined();
    expect(
      getNextPageFromPagination({
        pagination: { total: 100, page: 2, pageSize: 50 },
      }),
    ).toBeUndefined();
  });

  it('accepts snake_case page_size', () => {
    expect(
      getNextPageFromPagination({
        pagination: { total: 30, page: 1, page_size: 20 },
      }),
    ).toBe(2);
  });

  it('returns undefined when the page has no pagination meta', () => {
    expect(getNextPageFromPagination(undefined)).toBeUndefined();
    expect(getNextPageFromPagination({})).toBeUndefined();
    expect(getNextPageFromPagination({ pagination: null })).toBeUndefined();
  });
});
