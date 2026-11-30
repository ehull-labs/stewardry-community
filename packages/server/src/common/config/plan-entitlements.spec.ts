import {
  RESTRICTIVE_DEFAULT_LIMITS,
  parseDefaultLimits,
} from './plan-entitlements';

describe('PLAN_DEFAULT_LIMITS', () => {
  it.each([undefined, '', '  '])(
    'is the restrictive default when unset (%p)',
    (raw) => {
      expect(parseDefaultLimits(raw)).toEqual({
        limits: RESTRICTIVE_DEFAULT_LIMITS,
        invalid: false,
      });
    },
  );

  it('takes a JSON object of whole numbers', () => {
    expect(
      parseDefaultLimits('{"members":2,"invoices_per_month":5}').limits,
    ).toEqual({ members: 2, invoices_per_month: 5 });
  });

  it('takes {} as no limits', () => {
    expect(parseDefaultLimits('{}').limits).toEqual({});
  });

  it.each(['nope', '[1]', '{"members":-1}', '{"members":1.5}', '"5"', 'null'])(
    'falls back to the restrictive default on %p, and says so',
    (raw) => {
      expect(parseDefaultLimits(raw)).toEqual({
        limits: RESTRICTIVE_DEFAULT_LIMITS,
        invalid: true,
      });
    },
  );
});
