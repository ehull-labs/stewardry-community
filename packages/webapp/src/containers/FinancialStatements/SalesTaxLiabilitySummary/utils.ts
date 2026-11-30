import { SalesByItemsTableQuery } from '@bigcapital/sdk-ts';
import moment from 'moment';
import React, { useMemo } from 'react';
import intl from 'react-intl-universal';
import * as Yup from 'yup';
import { DEFAULT_REPORT_BASIS } from '../accountingBasis';
import {
  defaultReportPeriod,
  type MaybeFinancialYearStart,
  useFinancialYearStart,
} from '../reportPeriod';
import { salesTaxLiabilitySummaryDynamicColumns } from './dynamicColumns';
import { useSalesTaxLiabilitySummaryContext } from './SalesTaxLiabilitySummaryBoot';
import { useAppQueryString } from '@/hooks';
import { transformToForm } from '@/utils';

/**
 * Retrieves the default sales tax liability summary query.
 */
export const getDefaultSalesTaxLiablitySummaryQuery = (
  financialYearStart?: MaybeFinancialYearStart,
) => ({
  // This financial year so far.
  ...defaultReportPeriod(financialYearStart),
  // The organisation's basis unless the reader picks one.
  basis: DEFAULT_REPORT_BASIS,
  numberFormat: {},
});

/**
 * Parses the sales tax liability summary query.
 */
const parseSalesTaxLiabilitySummaryQuery = (
  locationQuery: Record<string, any>,
  financialYearStart: MaybeFinancialYearStart,
): SalesByItemsTableQuery => {
  const defaultQuery =
    getDefaultSalesTaxLiablitySummaryQuery(financialYearStart);

  const transformed = {
    ...defaultQuery,
    ...transformToForm(locationQuery, defaultQuery),
  };
  return {
    ...transformed,

    // Ensures the branches ids is always array.
    // branchesIds: castArray(transformed.branchesIds).map(Number),
  };
};

/**
 * Retrieves the sales tax liability summary query.
 */
export const useSalesTaxLiabilitySummaryQuery = () => {
  // Retrieves location query.
  const [locationQuery, setLocationQuery] = useAppQueryString();

  // Merges the default filter query with location URL query.
  const financialYearStart = useFinancialYearStart();
  const parsedQuery = useMemo(
    () => parseSalesTaxLiabilitySummaryQuery(locationQuery, financialYearStart),
    [locationQuery, financialYearStart],
  );
  return [parsedQuery, setLocationQuery] as const;
};

/**
 * Retrieves the sales tax liability summary default query.
 */
export const getSalesTaxLiabilitySummaryDefaultQuery = () => {
  return {
    basic: 'cash',
    fromDate: moment().toDate(),
    toDate: moment().toDate(),
  };
};

/**
 * Retrieves the sales tax liability summary query validation.
 */
export const getSalesTaxLiabilitySummaryQueryValidation = () =>
  Yup.object().shape({
    dateRange: Yup.string().optional(),
    fromDate: Yup.date().required().label(intl.get('fromDate')),
    toDate: Yup.date()
      .min(Yup.ref('fromDate'))
      .required()
      .label(intl.get('toDate')),
  });

/**
 * Retrieves the sales tax liability summary columns.
 */
export const useSalesTaxLiabilitySummaryColumns = () => {
  const { salesTaxLiabilitySummary } = useSalesTaxLiabilitySummaryContext();

  const table = (salesTaxLiabilitySummary as any)?.table;

  return salesTaxLiabilitySummaryDynamicColumns(table?.columns, table?.rows);
};
