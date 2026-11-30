import { readFileSync } from 'fs';
import { join } from 'path';
import { taxYearOf } from './tax-year';

/*
 * The cases the webapp's twin (packages/webapp/src/utils/tax-year.ts) runs
 * too, from one fixture, so the two cannot drift apart silently.
 */
describe('the tax year cases shared with the webapp', () => {
  const cases = JSON.parse(
    readFileSync(
      join(__dirname, '../../../../shared/fixtures/tax-year-cases.json'),
      'utf8',
    ),
  );

  it.each(cases.taxYearOf)(
    'puts $date in the tax year $expected.start to $expected.end',
    ({ date, expected }) => {
      expect(taxYearOf(date)).toEqual(expected);
    },
  );
});
