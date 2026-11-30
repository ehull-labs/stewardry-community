import { describe, expect, it } from 'vitest';
import { shortLayoutBoxes } from '../layout';

const shortLayout = [
  { key: 'turnover', kind: 'income', boxes: ['turnover'] },
  {
    key: 'interest_and_financial_charges',
    kind: 'expense',
    boxes: ['interest', 'financial_charges'],
  },
  {
    key: 'other_expenses',
    kind: 'expense',
    boxes: ['advertising', 'bad_debts', 'other_expenses'],
  },
];

describe('shortLayoutBoxes', () => {
  it('gives each short box the sum of the full boxes it names, in short layout order', () => {
    const boxes = [
      { key: 'interest', kind: 'expense', amount: 120.1, accountIds: [7] },
      { key: 'turnover', kind: 'income', amount: 5000, accountIds: [1] },
      {
        key: 'financial_charges',
        kind: 'expense',
        amount: 0.2,
        accountIds: [8],
      },
    ];

    expect(shortLayoutBoxes(boxes, shortLayout)).toEqual([
      {
        key: 'turnover',
        kind: 'income',
        amount: 5000,
        accountIds: [1],
        drillDown: false,
      },
      {
        key: 'interest_and_financial_charges',
        kind: 'expense',
        amount: 120.3,
        accountIds: [7, 8],
        drillDown: false,
      },
      {
        key: 'other_expenses',
        kind: 'expense',
        amount: 0,
        accountIds: [],
        drillDown: false,
      },
    ]);
  });

  it('sums every money column, so allowable and disallowable add up to the amount', () => {
    const boxes = [
      {
        key: 'advertising',
        kind: 'expense',
        amount: 100,
        allowable: 0,
        disallowable: 100,
        accountIds: [3],
      },
      {
        key: 'bad_debts',
        kind: 'expense',
        amount: 33.33,
        allowable: 33.33,
        disallowable: 0,
        accountIds: [4],
      },
      {
        key: 'other_expenses',
        kind: 'expense',
        amount: 10.01,
        allowable: 6.67,
        disallowable: 3.34,
        accountIds: [5],
      },
    ];

    const [, , other] = shortLayoutBoxes(boxes, shortLayout);

    expect(other).toEqual({
      key: 'other_expenses',
      kind: 'expense',
      amount: 143.34,
      allowable: 40,
      disallowable: 103.34,
      accountIds: [3, 4, 5],
      drillDown: false,
    });
  });

  it('keeps a negative box negative in its short box', () => {
    const boxes = [
      { key: 'interest', kind: 'expense', amount: -50, accountIds: [7] },
      {
        key: 'financial_charges',
        kind: 'expense',
        amount: 20,
        accountIds: [8],
      },
    ];

    expect(shortLayoutBoxes(boxes, shortLayout)[1].amount).toBe(-30);
  });

  it('names an account once when it sits in two of the full boxes', () => {
    const boxes = [
      { key: 'advertising', kind: 'expense', amount: 1, accountIds: [9, 3] },
      { key: 'bad_debts', kind: 'expense', amount: 1, accountIds: [3] },
    ];

    expect(shortLayoutBoxes(boxes, shortLayout)[2].accountIds).toEqual([9, 3]);
  });

  describe('drill-down', () => {
    const box = (key: string, accountIds: number[], drillDown: boolean) => ({
      key,
      kind: 'expense',
      amount: 1,
      accountIds,
      drillDown,
    });

    it('drills down when every full box with postings in it does', () => {
      const [, short] = shortLayoutBoxes(
        [box('interest', [7], true), box('financial_charges', [], false)],
        shortLayout,
      );
      expect(short.drillDown).toBe(true);
    });

    it('does not when one of its full boxes does not', () => {
      const [, short] = shortLayoutBoxes(
        [box('interest', [7], true), box('financial_charges', [8], false)],
        shortLayout,
      );
      expect(short.drillDown).toBe(false);
    });

    it('does not when nothing posted to it', () => {
      const [, short] = shortLayoutBoxes(
        [box('interest', [], false)],
        shortLayout,
      );
      expect(short.drillDown).toBe(false);
    });
  });
});
