import { isClaimFieldSet } from '../ClaimFields';

/**
 * The fields a mileage line records the miles on. Only the mileage endpoint
 * sets them, so the tax-year tally towards the 10,000-mile threshold cannot
 * be changed by an ordinary edit or an import.
 */
export const MILEAGE_LINE_FIELDS = [
  'allowanceType',
  'quantity',
  'unitRate',
] as const;

type MileageLine = Partial<
  Record<(typeof MILEAGE_LINE_FIELDS)[number], unknown>
>;

/**
 * Whether any of the lines carries a mileage field.
 * @param {MileageLine[]} lines
 * @returns {boolean}
 */
export const hasMileageFields = (lines: MileageLine[]): boolean =>
  lines.some((line) =>
    MILEAGE_LINE_FIELDS.some((field) => isClaimFieldSet(line?.[field])),
  );

/**
 * Whether a stored expense is a mileage claim: one of its lines records the
 * allowance it was worked out under.
 * @param {MileageLine[]} lines - The stored expense's categories.
 * @returns {boolean}
 */
export const isMileageClaim = (lines: MileageLine[]): boolean =>
  lines.some((line) => isClaimFieldSet(line?.allowanceType));
