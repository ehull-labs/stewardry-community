import { describe, expect, it } from 'vitest';
import { visiblePreferences } from '../visiblePreferences';

const MENU = [
  { text: 'General', href: '/preferences/general' },
  { text: 'Plans & billing', href: '/preferences/billing', needsBilling: true },
  { text: 'Users', href: '/preferences/users' },
];

describe('preferences menu', () => {
  const hrefs = (billingAvailable: boolean) =>
    visiblePreferences(MENU, billingAvailable).map((item) => item.href);

  it('offers Plans & billing where a billing service is configured', () => {
    expect(hrefs(true)).toEqual([
      '/preferences/general',
      '/preferences/billing',
      '/preferences/users',
    ]);
  });

  it('leaves it out where there is none, and nothing else', () => {
    expect(hrefs(false)).toEqual([
      '/preferences/general',
      '/preferences/users',
    ]);
  });
});
