import type { CreateExpenseDto } from '../dtos/Expense.dto';
import { ServiceError } from '@/modules/Items/ServiceError';
import { ERRORS } from '../constants';

/**
 * HMRC's simplified expenses for working from home: a flat amount a month,
 * set by the hours worked at home that month. These are HMRC values that
 * change from time to time; this is the one place they are kept.
 */
export interface UseOfHomeBand {
  minHours: number;
  /** The top of the band, or null for the open-ended top band. */
  maxHours: number | null;
  amount: number;
}

/** The bands, lowest first. */
export const USE_OF_HOME_BANDS: readonly UseOfHomeBand[] = [
  { minHours: 25, maxHours: 50, amount: 10 },
  { minHours: 51, maxHours: 100, amount: 18 },
  { minHours: 101, maxHours: null, amount: 26 },
];

/** Fewer hours than this in a month gives no claim. */
export const USE_OF_HOME_MINIMUM_HOURS = USE_OF_HOME_BANDS[0].minHours;

export interface UseOfHomeAllowance {
  hours: number;
  /** Whether the hours give a claim at all. */
  eligible: boolean;
  /** The flat amount for the month, in pounds; 0 when not eligible. */
  amount: number;
}

export interface UseOfHomeExpenseInput {
  /** The claim month, `YYYY-MM`. */
  month: string;
  hours: number;
  paymentAccountId: number;
  description?: string;
  referenceNo?: string;
  branchId?: number;
  publish?: boolean;
}

const bandFor = (hours: number): UseOfHomeBand | undefined =>
  USE_OF_HOME_BANDS.find(
    (band) =>
      hours >= band.minHours &&
      (band.maxHours === null || hours <= band.maxHours),
  );

/**
 * The flat amount for the hours worked at home in a month.
 * @param {number} hours
 * @returns {UseOfHomeAllowance}
 */
export const calculateUseOfHomeAllowance = (
  hours: number,
): UseOfHomeAllowance => {
  const band = bandFor(hours);
  return band
    ? { hours, eligible: true, amount: band.amount }
    : { hours, eligible: false, amount: 0 };
};

const CLAIM_MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * The first and last calendar days of a claim month, worked out on the
 * calendar alone (no time of day or time zone).
 * @param {string} month - `YYYY-MM`.
 * @returns {{ start: string; end: string }}
 */
export const claimMonthDates = (
  month: string,
): { start: string; end: string } => {
  const match = CLAIM_MONTH.exec(String(month));
  if (!match) {
    throw new ServiceError(
      ERRORS.USE_OF_HOME_MONTH_INVALID,
      'The claim month must be written YYYY-MM.',
    );
  }
  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  // Day 0 of the next month is the last day of this one.
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();

  return {
    start: `${year}-${pad(monthNumber)}-01`,
    end: `${year}-${pad(monthNumber)}-${pad(lastDay)}`,
  };
};

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * A claim month as people write it, e.g. `November 2026`.
 * @param {string} month - `YYYY-MM`.
 * @returns {string}
 */
export const formatClaimMonth = (month: string): string => {
  const [year, monthNumber] = month.split('-').map(Number);
  return `${MONTH_NAMES[monthNumber - 1]} ${year}`;
};

const bandLabel = (band: UseOfHomeBand) =>
  band.maxHours === null
    ? `${band.minHours} hours or more`
    : `${band.minHours} to ${band.maxHours} hours`;

/**
 * The expense a claim posts: one line to the use of home account, dated the
 * last day of the claim month, with the month and hours kept on the expense.
 * @param {UseOfHomeExpenseInput} input
 * @param {number} useOfHomeAccountId
 * @param {UseOfHomeAllowance} allowance - An eligible allowance.
 * @returns {CreateExpenseDto}
 */
export const buildUseOfHomeExpenseDto = (
  input: UseOfHomeExpenseInput,
  useOfHomeAccountId: number,
  allowance: UseOfHomeAllowance,
): CreateExpenseDto & { useOfHomeMonth: string; useOfHomeHours: number } => {
  const band = bandFor(allowance.hours);

  return {
    paymentDate: claimMonthDates(input.month).end as unknown as Date,
    paymentAccountId: input.paymentAccountId,
    description:
      input.description ||
      `Use of home: ${input.hours} hours in ${formatClaimMonth(input.month)}`,
    referenceNo: input.referenceNo,
    branchId: input.branchId,
    publish: Boolean(input.publish),
    useOfHomeMonth: input.month,
    useOfHomeHours: input.hours,
    categories: [
      {
        index: 1,
        expenseAccountId: useOfHomeAccountId,
        amount: allowance.amount,
        description: `Use of home flat rate, ${band ? bandLabel(band) : ''}`,
      },
    ],
  } as CreateExpenseDto & { useOfHomeMonth: string; useOfHomeHours: number };
};
