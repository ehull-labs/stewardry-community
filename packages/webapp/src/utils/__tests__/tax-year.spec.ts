import { describe, expect, it } from 'vitest';
import cases from '../../../../../shared/fixtures/tax-year-cases.json';
import { taxYearOf } from '../tax-year';

/*
 * The cases the server's twin (packages/server/src/utils/tax-year.ts) runs
 * too, from one fixture, so the two cannot drift apart silently.
 */
describe('the tax year cases shared with the server', () => {
  it.each(cases.taxYearOf)(
    'puts $date in the tax year $expected.start to $expected.end',
    ({ date, expected }) => {
      expect(taxYearOf(date)).toEqual(expected);
    },
  );
});
