import { describe, expect, it } from 'vitest';
import { ukFirst } from '../uk-first';

describe('ukFirst', () => {
  it('moves the British option to the top and keeps the rest in order', () => {
    expect(ukFirst(['AED', 'EUR', 'GBP', 'USD'], (c) => c === 'GBP')).toEqual([
      'GBP',
      'AED',
      'EUR',
      'USD',
    ]);
  });

  it('keeps several British options in their own order', () => {
    expect(
      ukFirst(['MM/DD/YY', 'DD/MM/YY', 'YY/MM/DD', 'DD/MM/yyyy'], (f) =>
        f.startsWith('DD'),
      ),
    ).toEqual(['DD/MM/YY', 'DD/MM/yyyy', 'MM/DD/YY', 'YY/MM/DD']);
  });

  it('returns the list unchanged when nothing is British', () => {
    expect(ukFirst(['EUR', 'USD'], (c) => c === 'GBP')).toEqual(['EUR', 'USD']);
  });
});
