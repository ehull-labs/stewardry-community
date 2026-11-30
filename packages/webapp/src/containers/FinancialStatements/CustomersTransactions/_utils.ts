import { TransactionsByCustomersTableQuery } from '@bigcapital/sdk-ts';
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

export const getCustomersTransactionsQuerySchema = () => {
  return Yup.object().shape({
    fromDate: Yup.date().required().label(intl.get('fromDate')),
    toDate: Yup.date()
      .min(Yup.ref('fromDate'))
      .required()
      .label(intl.get('toDate')),
  });
};

export const getCustomersTransactionsDefaultQuery = (
  financialYearStart?: MaybeFinancialYearStart,
) => ({
  // This financial year so far.
  ...defaultReportPeriod(financialYearStart),
  customersIds: [] as string[],
  filterByOption: 'with-transactions',
  numberFormat: {},
});

const parseCustomersTransactionsQuery = (
  query: Record<string, any>,
  financialYearStart: MaybeFinancialYearStart,
): TransactionsByCustomersTableQuery => {
  const defaultQuery = getCustomersTransactionsDefaultQuery(financialYearStart);

  const transformedQuery = {
    ...defaultQuery,
    ...transformToForm(query, defaultQuery),
  };
  return {
    ...transformedQuery,
    customersIds: castArray(transformedQuery.customersIds).map(Number),
  };
};

export const useCustomersTransactionsQuery = () => {
  const [locationQuery, setLocationQuery] = useAppQueryString();

  const financialYearStart = useFinancialYearStart();

  const query = useMemo(
    () => parseCustomersTransactionsQuery(locationQuery, financialYearStart),
    [locationQuery, financialYearStart],
  );
  return [query, setLocationQuery] as const;
};
