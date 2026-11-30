import { describe, expect, it } from 'vitest';
import { hasSelfEmploymentSummary } from '../availability';

describe('hasSelfEmploymentSummary', () => {
  it.each(['sole_trader', 'partnership'])('is offered to a %s', (type) => {
    expect(hasSelfEmploymentSummary(type)).toBe(true);
  });

  it.each(['limited_company', 'llp', null, undefined])(
    'is not offered to %s',
    (type) => {
      expect(hasSelfEmploymentSummary(type)).toBe(false);
    },
  );
});
