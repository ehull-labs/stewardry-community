import * as crypto from 'crypto';
import {
  digitalRecords,
  DigitalRecordAccount,
  DigitalRecordPosting,
} from './DigitalRecords';

const sha256 = (text: string) =>
  crypto.createHash('sha256').update(text, 'utf8').digest('hex');

const posting = (
  overrides: Partial<DigitalRecordPosting> = {},
): DigitalRecordPosting => ({
  referenceType: 'Expense',
  referenceId: 7,
  date: '2026-05-01',
  accountId: 1001,
  amount: 40,
  ...overrides,
});

describe('digitalRecords', () => {
  it('hashes each source transaction as a JSON row, one per line', () => {
    const { digitalRecordHash } = digitalRecords([posting()], []);

    expect(digitalRecordHash).toBe(
      sha256('["Expense",7,"2026-05-01",1001,"40.00"]\n'),
    );
  });

  it('sorts the rows by reference type, reference ID, date and account', () => {
    const rows = [
      posting({ referenceType: 'SaleInvoice', referenceId: 2, accountId: 5 }),
      posting({ referenceType: 'Expense', referenceId: 10, accountId: 9 }),
      posting({ referenceType: 'Expense', referenceId: 9, accountId: 9 }),
      posting({ referenceType: 'Expense', referenceId: 9, accountId: 3 }),
    ];

    expect(digitalRecords(rows, []).digitalRecordHash).toBe(
      sha256(
        '["Expense",9,"2026-05-01",3,"40.00"]\n' +
          '["Expense",9,"2026-05-01",9,"40.00"]\n' +
          '["Expense",10,"2026-05-01",9,"40.00"]\n' +
          '["SaleInvoice",2,"2026-05-01",5,"40.00"]\n',
      ),
    );
    expect(digitalRecords([...rows].reverse(), []).digitalRecordHash).toBe(
      digitalRecords(rows, []).digitalRecordHash,
    );
  });

  it("sums a transaction's postings to one account into one row", () => {
    const { digitalRecordHash } = digitalRecords(
      [posting({ amount: 12.5 }), posting({ amount: 0.25 })],
      [],
    );

    expect(digitalRecordHash).toBe(
      sha256('["Expense",7,"2026-05-01",1001,"12.75"]\n'),
    );
  });

  it('writes negative amounts with a minus sign and two decimals', () => {
    expect(
      digitalRecords([posting({ amount: -3.1 })], []).digitalRecordHash,
    ).toBe(sha256('["Expense",7,"2026-05-01",1001,"-3.10"]\n'));
  });

  it('hashes no rows when nothing is behind the totals', () => {
    expect(digitalRecords([], [])).toEqual({
      transactionCount: 0,
      digitalRecordHash: sha256(''),
    });
  });

  it('counts each source transaction once, however many postings it has', () => {
    const { transactionCount } = digitalRecords(
      [
        posting({ accountId: 1 }),
        posting({ accountId: 2 }),
        posting({ referenceId: 8 }),
        posting({ referenceType: 'Bill', referenceId: 7 }),
      ],
      [],
    );

    expect(transactionCount).toBe(3);
  });

  it.each([
    ['amount', { amount: 40.01 }],
    ['date', { date: '2026-05-02' }],
    ['account', { accountId: 1002 }],
    ['reference', { referenceId: 8 }],
  ])("changes when a transaction's %s changes", (_field, change) => {
    expect(digitalRecords([posting(change)], []).digitalRecordHash).not.toBe(
      digitalRecords([posting()], []).digitalRecordHash,
    );
  });

  describe('with the contributing accounts', () => {
    const office: DigitalRecordAccount = {
      id: 1001,
      taxCategory: 'office_costs',
      businessUsePercent: 100,
      disallowable: false,
    };

    it('adds a row per contributing account of its tax category, business use and disallowable switch, after the transactions', () => {
      const other: DigitalRecordAccount = { ...office, id: 1002 };

      expect(
        digitalRecords(
          [posting({ accountId: 1002 }), posting()],
          [other, office, { ...office, id: 1003 }],
        ).digitalRecordHash,
      ).toBe(
        sha256(
          '["Expense",7,"2026-05-01",1001,"40.00"]\n' +
            '["Expense",7,"2026-05-01",1002,"40.00"]\n' +
            '["Account",1001,"office_costs",100,false]\n' +
            '["Account",1002,"office_costs",100,false]\n',
        ),
      );
    });

    it.each([
      ['tax category', { taxCategory: 'other_expenses' }],
      ['business use percentage', { businessUsePercent: 70 }],
      ['disallowable switch', { disallowable: true }],
    ])("changes when a contributing account's %s changes", (_field, change) => {
      expect(
        digitalRecords([posting()], [{ ...office, ...change }])
          .digitalRecordHash,
      ).not.toBe(digitalRecords([posting()], [office]).digitalRecordHash);
    });

    it('ignores an account that posted nothing behind the totals', () => {
      expect(
        digitalRecords(
          [posting()],
          [office, { ...office, id: 9, disallowable: true }],
        ).digitalRecordHash,
      ).toBe(digitalRecords([posting()], [office]).digitalRecordHash);
    });
  });
});
