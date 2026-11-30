import moment from 'moment';
import type { components } from '@bigcapital/sdk-ts';

/*
 * Warnings the server returns with a saved expense: it was saved, but the
 * user should look again. The server sends a stable type and its payload;
 * the words are the webapp's, in the user's language.
 */

export type ExpenseWarning = components['schemas']['ExpenseWarningDto'];

export interface ExpenseWarningMessage {
  /** The intl key. */
  key: string;
  values: Record<string, string | number>;
}

/**
 * The messages to show for an expense's warnings, in order. A warning type
 * this webapp does not know is skipped.
 * @param {ExpenseWarning[]} warnings
 * @returns {ExpenseWarningMessage[]}
 */
export const expenseWarningMessages = (
  warnings: ReadonlyArray<ExpenseWarning> | null | undefined,
): ExpenseWarningMessage[] =>
  (warnings ?? []).flatMap((warning) => {
    switch (warning.type) {
      case 'USE_OF_HOME_ALREADY_CLAIMED':
        return [
          {
            key: 'expense.warning.use_of_home_already_claimed',
            values: {
              expenseId: warning.payload.expenseId,
              month: moment(warning.payload.month, 'YYYY-MM').format(
                'MMMM YYYY',
              ),
            },
          },
        ];
      default:
        return [];
    }
  });
