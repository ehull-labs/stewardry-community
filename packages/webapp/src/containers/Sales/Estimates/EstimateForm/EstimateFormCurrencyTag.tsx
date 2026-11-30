import { useFormikContext } from 'formik';
import React from 'react';
import { useEstimateFormContext } from './EstimateFormProvider';
import { useEstimateIsForeignCustomer } from './utils';
import type { EstimateFormValues } from './utils';
import { BaseCurrency, BaseCurrencyRoot } from '@/components';

/**
 * Estimate form currency tag.
 * @returns
 */
export function EstimateFromCurrencyTag() {
  const { customers } = useEstimateFormContext();
  const { values } = useFormikContext<EstimateFormValues>();
  const isForeignCustomer = useEstimateIsForeignCustomer();

  const selectCustomer = customers.find((c) => c.id === values.customerId);

  if (!isForeignCustomer) {
    return null;
  }
  return (
    <BaseCurrencyRoot>
      <BaseCurrency currency={selectCustomer?.currencyCode} />
    </BaseCurrencyRoot>
  );
}
