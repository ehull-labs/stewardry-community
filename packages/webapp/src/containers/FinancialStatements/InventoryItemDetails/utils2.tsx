import { castArray } from 'lodash';
import React from 'react';
import intl from 'react-intl-universal';
import * as Yup from 'yup';
import { transformFilterFormToQuery } from '../common';
import {
  defaultReportPeriod,
  type MaybeFinancialYearStart,
  useFinancialYearStart,
} from '../reportPeriod';
import { useAppQueryString } from '@/hooks';
import { transformToForm } from '@/utils';

/**
 * Retrieves inventory item details default query.
 */
export const getInventoryItemDetailsDefaultQuery = (
  financialYearStart?: MaybeFinancialYearStart,
) => ({
  // This financial year so far.
  ...defaultReportPeriod(financialYearStart),
  itemsIds: [] as string[],
  warehousesIds: [] as string[],
  branchesIds: [] as string[],
  numberFormat: {} as Record<string, unknown>,
});

/**
 * Retrieves inventory item details query schema.
 * @returns {Yup}
 */
export const getInventoryItemDetailsQuerySchema = () => {
  return Yup.object().shape({
    fromDate: Yup.date().required().label(intl.get('fromDate')),
    toDate: Yup.date()
      .min(Yup.ref('fromDate'))
      .required()
      .label(intl.get('toDate')),
  });
};

/**
 * Parses inventory item details browser location query.
 */
const parseInventoryItemDetailsQuery = (
  locationQuery: Record<string, unknown>,
  financialYearStart: MaybeFinancialYearStart,
) => {
  const defaultQuery = getInventoryItemDetailsDefaultQuery(financialYearStart);

  const transformed = {
    ...defaultQuery,
    ...transformToForm(locationQuery, defaultQuery),
  };

  return {
    ...transformed,

    // Ensure the branches, warehouses and items ids is always array.
    itemsIds: castArray(transformed.itemsIds),
    branchesIds: castArray(transformed.branchesIds),
    warehousesIds: castArray(transformed.warehousesIds),
  };
};

/**
 * State setter/getter of inventory valuation browser location query.
 */
export const useInventoryValuationQuery = () => {
  // Retrieves location query.
  const [locationQuery, setLocationQuery] = useAppQueryString();

  // Merges the default filter query with location URL query.
  const financialYearStart = useFinancialYearStart();
  const query = React.useMemo(
    () => parseInventoryItemDetailsQuery(locationQuery, financialYearStart),
    [locationQuery, financialYearStart],
  );

  return {
    query,
    locationQuery,
    setLocationQuery,
  };
};

/**
 * Retrieves the inventory valuation http query.
 * @returns {Object}
 */
export const useInventoryValuationHttpQuery = () => {
  const { query } = useInventoryValuationQuery();

  return React.useMemo(
    () => transformFilterFormToQuery(query) as Record<string, unknown>,
    [query],
  );
};
