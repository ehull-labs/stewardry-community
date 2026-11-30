import { TrialBalanceTableQuery } from '@bigcapital/sdk-ts';
import { castArray } from 'lodash';
import React from 'react';
import { DEFAULT_REPORT_BASIS } from '../accountingBasis';
import { transformFilterFormToQuery } from '../common';
import {
  defaultReportPeriod,
  type MaybeFinancialYearStart,
  useFinancialYearStart,
} from '../reportPeriod';
import { useAppQueryString } from '@/hooks';
import { transformToForm } from '@/utils';

type TrialBalanceQuery = TrialBalanceTableQuery & { filterByOption?: string };

/**
 * Retrieves the default trial balance query.
 */
export function getDefaultTrialBalanceQuery(
  financialYearStart?: MaybeFinancialYearStart,
): TrialBalanceQuery {
  return {
    // This financial year so far.
    ...defaultReportPeriod(financialYearStart),
    // The organisation's basis unless the reader picks one.
    basis: DEFAULT_REPORT_BASIS,
    filterByOption: 'with-transactions',
    branchesIds: [] as number[],
    numberFormat: {},
  };
}

/**
 * Parses the trial balance sheet query of browser location.
 */
const parseTrialBalanceSheetQuery = (
  locationQuery: Record<string, unknown>,
  financialYearStart: MaybeFinancialYearStart,
): TrialBalanceQuery => {
  const defaultQuery = getDefaultTrialBalanceQuery(financialYearStart);
  const transformed = {
    ...defaultQuery,
    ...transformToForm(locationQuery, defaultQuery),
  };
  return {
    ...transformed,
    // Ensures the branches ids is always array.
    branchesIds: castArray(transformed.branchesIds).map((id) => Number(id)),
  };
};

/**
 * Retrieves the trial balance sheet query.
 */
export const useTrialBalanceSheetQuery = () => {
  // Retrieves location query.
  const [locationQuery, setLocationQuery] = useAppQueryString();

  // Merges the default filter query with location URL query.
  const financialYearStart = useFinancialYearStart();
  const query = React.useMemo(
    () => parseTrialBalanceSheetQuery(locationQuery, financialYearStart),
    [locationQuery, financialYearStart],
  );

  return {
    query,
    locationQuery,
    setLocationQuery,
  };
};

/**
 * Retrieves the trial balance sheet http query.
 * @returns {object}
 */
export const useTrialBalanceSheetHttpQuery = () => {
  const { query } = useTrialBalanceSheetQuery();
  return React.useMemo(() => transformFilterFormToQuery(query), [query]);
};
