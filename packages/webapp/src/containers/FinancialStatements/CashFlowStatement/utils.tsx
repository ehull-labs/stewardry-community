import { castArray } from 'lodash';
import React from 'react';
import { DEFAULT_REPORT_BASIS } from '../accountingBasis';
import {
  defaultReportPeriod,
  type MaybeFinancialYearStart,
  useFinancialYearStart,
} from '../reportPeriod';
import { useAppQueryString } from '@/hooks';
import { transformToForm } from '@/utils';

export const getDefaultCashFlowSheetQuery = (
  financialYearStart?: MaybeFinancialYearStart,
) => {
  return {
    // This financial year so far.
    ...defaultReportPeriod(financialYearStart),
    // The organisation's basis unless the reader picks one.
    basis: DEFAULT_REPORT_BASIS,
    displayColumnsType: 'total',
    filterByOption: 'with-transactions',
    branchesIds: [],
    numberFormat: {},
  };
};

const parseCashflowQuery = (
  query: Record<string, unknown>,
  financialYearStart: MaybeFinancialYearStart,
) => {
  const defaultQuery = getDefaultCashFlowSheetQuery(financialYearStart);

  const transformed = {
    ...defaultQuery,
    ...transformToForm(query, defaultQuery),
  };
  return {
    ...transformed,

    // Ensures the branches ids is always array.
    branchesIds: castArray(transformed.branchesIds),
  };
};

/**
 * Retrieves the cashflow statement query.
 */
export const useCashflowStatementQuery = () => {
  // Retrieves location query.
  const [locationQuery, setLocationQuery] = useAppQueryString();

  // Merges the default filter query with location URL query.
  const financialYearStart = useFinancialYearStart();
  const query = React.useMemo(
    () => parseCashflowQuery(locationQuery, financialYearStart),
    [locationQuery, financialYearStart],
  );

  return {
    query,
    locationQuery,
    setLocationQuery,
  };
};
