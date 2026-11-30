import moment from 'moment';
import { useMemo } from 'react';
import { useCurrentOrganizationMetadata } from '@/hooks/query/organization/queries';
import {
  financialYearStartDate,
  financialYearToDate,
  type DateRange,
  type FinancialYearStartDate,
} from '@/utils/financial-year';

export type MaybeFinancialYearStart = FinancialYearStartDate | null | undefined;

/** A financial year that starts with the calendar year. */
const FIRST_OF_JANUARY: FinancialYearStartDate = { startMonth: 1, startDay: 1 };

/**
 * The period every report opens on: this financial year so far, as the
 * dashboard's year. Until the organisation is known, the calendar year so far.
 * Kept apart from the report basis on purpose: the period is the reader's,
 * the basis the organisation's.
 * @param {FinancialYearStartDate} financialYearStart - The organisation's.
 * @param {string} asOf - `YYYY-MM-DD`, today unless given.
 * @returns {DateRange}
 */
export const defaultReportPeriod = (
  financialYearStart?: MaybeFinancialYearStart,
  asOf: string = moment().format('YYYY-MM-DD'),
): DateRange =>
  financialYearToDate(financialYearStart ?? FIRST_OF_JANUARY, asOf);

/**
 * The current organisation's financial year start. The organisation is
 * loaded before any report renders; until then, the 1st of January.
 * @returns {FinancialYearStartDate}
 */
export function useFinancialYearStart(): FinancialYearStartDate {
  const metadata = useCurrentOrganizationMetadata();
  const fiscalYear = metadata?.fiscalYear;
  const fiscalYearStartDay = metadata?.fiscalYearStartDay;

  return useMemo(
    () => financialYearStartDate({ fiscalYear, fiscalYearStartDay }),
    [fiscalYear, fiscalYearStartDay],
  );
}
