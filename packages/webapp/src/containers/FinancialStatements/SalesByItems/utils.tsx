import { SalesByItemsTableQuery } from '@bigcapital/sdk-ts';
import { castArray } from 'lodash';
import React from 'react';
import intl from 'react-intl-universal';
import * as Yup from 'yup';
import {
  defaultReportPeriod,
  type MaybeFinancialYearStart,
  useFinancialYearStart,
} from '../reportPeriod';
import { useAppQueryString } from '@/hooks';
import { transformToForm } from '@/utils';

/**
 * Retrieves the validation schema.
 */
export const getSalesByItemsQueryShema = () => {
  return Yup.object().shape({
    fromDate: Yup.date().required().label(intl.get('from_date')),
    toDate: Yup.date()
      .min(Yup.ref('fromDate'))
      .required()
      .label(intl.get('to_date')),
  });
};

/**
 * Retrieves the default query.
 */
export const getDefaultSalesByItemsQuery = (
  financialYearStart?: MaybeFinancialYearStart,
) => ({
  // This financial year so far.
  ...defaultReportPeriod(financialYearStart),
  filterByOption: 'with-transactions',
  itemsIds: [],
  numberFormat: {},
});

/**
 * Parses sales by items query of browser location.
 */
const parseSalesByItemsQuery = (
  locationQuery: Record<string, unknown>,
  financialYearStart: MaybeFinancialYearStart,
): SalesByItemsTableQuery => {
  const defaultQuery = getDefaultSalesByItemsQuery(financialYearStart);
  const transformed = {
    ...defaultQuery,
    ...transformToForm(locationQuery, defaultQuery),
  };
  return {
    ...transformed,
    itemsIds: castArray(transformed.itemsIds).map(Number),
  };
};

/**
 * Sales by items query state.
 */
export const useSalesByItemsQuery = () => {
  // Retrieves location query.
  const [locationQuery, setLocationQuery] = useAppQueryString();

  // Merges the default filter query with location URL query.
  const financialYearStart = useFinancialYearStart();
  const query = React.useMemo(
    () => parseSalesByItemsQuery(locationQuery, financialYearStart),
    [locationQuery, financialYearStart],
  );
  return { query, locationQuery, setLocationQuery };
};
