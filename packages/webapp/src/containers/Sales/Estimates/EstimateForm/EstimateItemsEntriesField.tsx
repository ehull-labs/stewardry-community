import { x } from '@xstyled/emotion';
import { FastField } from 'formik';
import React from 'react';
import { useEstimateFormContext } from './EstimateFormProvider';
import { entriesFieldShouldUpdate } from './utils';
import type { EstimateFormValues } from './utils';
import type { FieldProps } from 'formik';
import { ItemsEntriesTable } from '@/containers/Entries/ItemsEntriesTable';

/**
 * Estimate form items entries editor.
 */
export function EstimateFormItemsEntriesField() {
  const { items } = useEstimateFormContext();

  return (
    <x.div p="18px 32px 0">
      <FastField
        name={'entries'}
        items={items}
        shouldUpdate={entriesFieldShouldUpdate}
      >
        {({
          form: { values, setFieldValue },
          field: { value },
          meta: { error },
        }: FieldProps<any[], EstimateFormValues>) => (
          <ItemsEntriesTable
            // Free-text lines are booked to this, or the default income account.
            accountColumn={true}
            // Under 640px the lines show as cards with a line editor.
            phoneCards={true}
            value={value}
            onChange={(entries) => {
              setFieldValue('entries', entries);
            }}
            items={items}
            errors={error}
            linesNumber={4}
            currencyCode={values.currencyCode}
            enableTaxRates={false}
          />
        )}
      </FastField>
    </x.div>
  );
}
