import { splitAllowable } from './BusinessUseSplit';

describe('splitAllowable', () => {
  it('reports everything as allowable at 100% business use', () => {
    expect(
      splitAllowable(4250, { disallowable: false, businessUsePercent: 100 }),
    ).toEqual({ allowable: 4250, disallowable: 0 });
  });

  it('reports everything as disallowable on a disallowable account', () => {
    expect(
      splitAllowable(4250, { disallowable: true, businessUsePercent: 70 }),
    ).toEqual({ allowable: 0, disallowable: 4250 });
  });

  it('puts the rounding remainder of a 70% £10.01 cost in disallowable', () => {
    expect(
      splitAllowable(1001, { disallowable: false, businessUsePercent: 70 }),
    ).toEqual({ allowable: 700, disallowable: 301 });
  });

  it('splits a refund the same way as the cost it reverses', () => {
    expect(
      splitAllowable(-1001, { disallowable: false, businessUsePercent: 70 }),
    ).toEqual({ allowable: -700, disallowable: -301 });
  });

  it('reports everything as disallowable at 0% business use', () => {
    expect(
      splitAllowable(999, { disallowable: false, businessUsePercent: 0 }),
    ).toEqual({ allowable: 0, disallowable: 999 });
  });

  it('treats a missing business use percentage as 100%', () => {
    expect(
      splitAllowable(999, { disallowable: false, businessUsePercent: null }),
    ).toEqual({ allowable: 999, disallowable: 0 });
  });

  it.each([
    [1, 50, 0, 1],
    [3, 50, 1, 2],
    [12345, 33, 4073, 8272],
    [10000, 70, 7000, 3000],
  ])(
    'splits %i pence at %i%% into %i allowable and %i disallowable',
    (amount, businessUsePercent, allowable, disallowable) => {
      expect(
        splitAllowable(amount, { disallowable: false, businessUsePercent }),
      ).toEqual({ allowable, disallowable });
    },
  );
});
