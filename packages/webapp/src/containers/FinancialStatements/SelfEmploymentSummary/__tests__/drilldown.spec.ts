import * as qs from 'qs';
import { describe, expect, it } from 'vitest';
import { generalLedgerDrilldownUrl } from '../drilldown';

const period = { fromDate: '2026-04-06', toDate: '2026-07-05' };

describe('generalLedgerDrilldownUrl', () => {
  it("opens the General Ledger on the box's accounts, period and basis", () => {
    expect(
      generalLedgerDrilldownUrl(
        { accountIds: [12, 7], drillDown: true },
        period,
        'cash',
      ),
    ).toBe(
      '/financial-reports/general-ledger?fromDate=2026-04-06&toDate=2026-07-05&basis=cash&accountsIds=12&accountsIds=7',
    );
  });

  it('reads back as the filters the General Ledger parses from its URL', () => {
    const url = generalLedgerDrilldownUrl(
      { accountIds: [12, 7], drillDown: true },
      period,
      'accrual',
    );
    const search = String(url).split('?')[1];

    expect(qs.parse(search)).toEqual({
      fromDate: '2026-04-06',
      toDate: '2026-07-05',
      basis: 'accrual',
      accountsIds: ['12', '7'],
    });
  });

  it('opens on a single account, as for an uncategorised account', () => {
    expect(
      generalLedgerDrilldownUrl(
        { accountIds: [31], drillDown: true },
        period,
        'accrual',
      ),
    ).toBe(
      '/financial-reports/general-ledger?fromDate=2026-04-06&toDate=2026-07-05&basis=accrual&accountsIds=31',
    );
  });

  it('gives no link for a box without accounts, since an empty filter would show every account', () => {
    expect(
      generalLedgerDrilldownUrl(
        { accountIds: [], drillDown: true },
        period,
        'cash',
      ),
    ).toBeNull();
  });

  it('gives no link where the General Ledger would add sub-accounts summed elsewhere', () => {
    expect(
      generalLedgerDrilldownUrl(
        { accountIds: [12], drillDown: false },
        period,
        'cash',
      ),
    ).toBeNull();
  });
});
