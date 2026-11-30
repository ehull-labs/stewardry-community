import moment from 'moment';
import type {
  UseOfHomeExpenseFormValues,
  UseOfHomeExpenseRequest,
} from './types';

/**
 * The months a claim can be made for: this month and the ones before it,
 * newest first, plus the month of a claim being edited if it is older.
 * Named in the user's language by moment's locale.
 * @param {string} today - `YYYY-MM-DD`.
 * @param {number} count - How many months back to offer.
 * @param {string} selected - The month of the claim being edited.
 */
export const claimMonthOptions = (
  today: string,
  count = 24,
  selected?: string,
): Array<{ key: string; name: string }> => {
  const thisMonth = moment(today, 'YYYY-MM-DD').startOf('month');
  const keys = Array.from({ length: count }, (_, i) =>
    thisMonth.clone().subtract(i, 'months').format('YYYY-MM'),
  );
  if (selected && !keys.includes(selected)) {
    keys.push(selected);
  }
  return keys.map((key) => ({
    key,
    name: moment(key, 'YYYY-MM').format('MMMM YYYY'),
  }));
};

export const defaultUseOfHomeExpense = (
  today: string,
): UseOfHomeExpenseFormValues => ({
  month: today.slice(0, 7),
  hours: '',
  paymentAccountId: '',
  description: '',
  referenceNo: '',
  branchId: '',
  publish: true,
});

const blank = (value: unknown) =>
  value === '' || value === null || value === undefined;

/**
 * The form values as the use of home endpoint takes them.
 */
export const transformUseOfHomeFormToRequest = (
  values: UseOfHomeExpenseFormValues,
): UseOfHomeExpenseRequest => ({
  month: values.month,
  hours: Number(values.hours),
  paymentAccountId: Number(values.paymentAccountId),
  ...(blank(values.description) ? {} : { description: values.description }),
  ...(blank(values.referenceNo) ? {} : { referenceNo: values.referenceNo }),
  ...(blank(values.branchId) ? {} : { branchId: Number(values.branchId) }),
  publish: Boolean(values.publish),
});

// What the server writes when the description is left blank, e.g.
// `Use of home: 60 hours in November 2026`; written again on save.
const SERVER_DESCRIPTION = /^Use of home: \d+ hours in /;

type StoredUseOfHomeClaim = {
  id?: number;
  useOfHomeMonth: string;
  useOfHomeHours: number;
  paymentAccountId: number;
  description?: string | null;
  referenceNo?: string | null;
  branchId?: number | null;
  isPublished?: boolean;
};

/**
 * The form values for editing a stored use of home claim.
 */
export const transformExpenseToUseOfHomeForm = (
  expense: StoredUseOfHomeClaim,
): UseOfHomeExpenseFormValues => {
  const description = expense.description ?? '';
  return {
    month: expense.useOfHomeMonth,
    hours: expense.useOfHomeHours,
    paymentAccountId: expense.paymentAccountId,
    description: SERVER_DESCRIPTION.test(description) ? '' : description,
    referenceNo: expense.referenceNo ?? '',
    branchId: expense.branchId ?? '',
    publish: Boolean(expense.isPublished),
  };
};
