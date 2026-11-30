import { TransactionsByVendorsTableQuery } from '@bigcapital/sdk-ts';
import { castArray } from 'lodash';
import { useMemo } from 'react';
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
 * The validation schema of vendors transactions.
 */
export const getVendorTransactionsQuerySchema = () => {
  return Yup.object().shape({
    fromDate: Yup.date().required().label(intl.get('fromDate')),
    toDate: Yup.date()
      .min(Yup.ref('fromDate'))
      .required()
      .label(intl.get('toDate')),
  });
};

/**
 * Retrieves the default query of vendors transactions.
 */
export const getVendorsTransactionsDefaultQuery = (
  financialYearStart?: MaybeFinancialYearStart,
) => ({
  // This financial year so far.
  ...defaultReportPeriod(financialYearStart),
  vendorsIds: [] as number[],
  numberFormat: {},
});

/**
 * Parses the query of vendors transactions.
 */
const parseVendorsTransactionsQuery = (
  query: Record<string, unknown>,
  financialYearStart: MaybeFinancialYearStart,
): TransactionsByVendorsTableQuery => {
  const defaultQuery = getVendorsTransactionsDefaultQuery(financialYearStart);
  const transformed = {
    ...defaultQuery,
    ...transformToForm(query, defaultQuery),
  };
  return {
    ...transformed,
    vendorsIds: castArray(transformed.vendorsIds ?? []).map(Number),
  };
};

/**
 * Retrieves the query of vendors transactions.
 */
export const useVendorsTransactionsQuery = () => {
  const [locationQuery, setLocationQuery] = useAppQueryString();

  const financialYearStart = useFinancialYearStart();

  const query = useMemo(
    () => parseVendorsTransactionsQuery(locationQuery, financialYearStart),
    [locationQuery, financialYearStart],
  );
  return [query, setLocationQuery] as const;
};
