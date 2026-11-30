import { describe, expect, it } from 'vitest';
import { expenseWarningMessages } from '../warnings';

describe('expenseWarningMessages', () => {
  it('words a use of home month already claimed at the flat rate', () => {
    expect(
      expenseWarningMessages([
        {
          type: 'USE_OF_HOME_ALREADY_CLAIMED',
          payload: { expenseId: 42, month: '2026-05' },
        },
      ]),
    ).toEqual([
      {
        key: 'expense.warning.use_of_home_already_claimed',
        values: { expenseId: 42, month: 'May 2026' },
      },
    ]);
  });

  it('has nothing to say for an expense saved without warnings', () => {
    expect(expenseWarningMessages(undefined)).toEqual([]);
    expect(expenseWarningMessages([])).toEqual([]);
  });

  it('skips a warning type it does not know', () => {
    expect(
      expenseWarningMessages([{ type: 'SOMETHING_NEW', payload: {} } as never]),
    ).toEqual([]);
  });
});
