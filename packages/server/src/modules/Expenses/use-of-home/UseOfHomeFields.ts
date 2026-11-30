import { isClaimFieldSet } from '../ClaimFields';

/**
 * The fields a use of home claim records its month and hours on. Only the
 * use of home endpoint sets them, so the hours and the monthly amount always
 * agree and a month cannot be claimed twice through an ordinary edit or an
 * import.
 */
export const USE_OF_HOME_FIELDS = ['useOfHomeMonth', 'useOfHomeHours'] as const;

type UseOfHomeRecord = Partial<
  Record<(typeof USE_OF_HOME_FIELDS)[number], unknown>
>;

/**
 * Whether an expense (stored, or as a DTO) carries a use of home field.
 * @param {UseOfHomeRecord} expense
 * @returns {boolean}
 */
export const hasUseOfHomeFields = (expense: UseOfHomeRecord): boolean =>
  USE_OF_HOME_FIELDS.some((field) => isClaimFieldSet(expense?.[field]));

/**
 * Whether a stored expense is a use of home claim: it records a claim month.
 * @param {UseOfHomeRecord} expense
 * @returns {boolean}
 */
export const isUseOfHomeClaim = (expense: UseOfHomeRecord): boolean =>
  isClaimFieldSet(expense?.useOfHomeMonth);
