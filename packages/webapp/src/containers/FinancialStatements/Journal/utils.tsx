import React from 'react';
import { DEFAULT_REPORT_BASIS } from '../accountingBasis';
import {
  defaultReportPeriod,
  type MaybeFinancialYearStart,
  useFinancialYearStart,
} from '../reportPeriod';
import { useAppQueryString } from '@/hooks';
import { transformToForm } from '@/utils';

/**
 * Retrieves the default journal report query.
 */
export const getDefaultJournalQuery = (
  financialYearStart?: MaybeFinancialYearStart,
) => {
  return {
    // This financial year so far.
    ...defaultReportPeriod(financialYearStart),
    // The organisation's basis unless the reader picks one.
    basis: DEFAULT_REPORT_BASIS,
  };
};

/**
 * Parses balance sheet query.
 */
const parseJournalQuery = (
  locationQuery: Record<string, unknown>,
  financialYearStart: MaybeFinancialYearStart,
) => {
  const defaultQuery = getDefaultJournalQuery(financialYearStart);

  return {
    ...defaultQuery,
    ...transformToForm(locationQuery, defaultQuery),
  };
};

/**
 * Retrieves the journal sheet query.
 */
export const useJournalQuery = () => {
  // Retrieves location query.
  const [locationQuery, setLocationQuery] = useAppQueryString();

  // Merges the default filter query with location URL query.
  const financialYearStart = useFinancialYearStart();
  const query = React.useMemo(
    () => parseJournalQuery(locationQuery, financialYearStart),
    [locationQuery, financialYearStart],
  );

  return {
    query,
    locationQuery,
    setLocationQuery,
  };
};
