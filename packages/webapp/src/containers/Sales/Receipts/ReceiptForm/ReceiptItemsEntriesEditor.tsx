import { x } from '@xstyled/emotion';
import { FastField } from 'formik';
import React from 'react';
import { useReceiptFormContext } from './ReceiptFormProvider';
import { entriesFieldShouldUpdate } from './utils';
import type { ReceiptFormValues } from './utils';
import type { FieldProps } from 'formik';
import { EntriesActionsBar } from '@/containers/Entries/EntriesActionBar';
import { EntriesInclusiveTaxSelect } from '@/containers/Entries/EntriesInclusiveTaxSelect';
import { ItemsEntriesTable } from '@/containers/Entries/ItemsEntriesTable';
import { TaxType } from '@/interfaces/TaxRates';

export function ReceiptItemsEntriesEditor() {
  const { items, taxRates } = useReceiptFormContext();

  return (
    <x.div p="18px 32px 0">
      <EntriesActionsBar>
        <EntriesInclusiveTaxSelect />
      </EntriesActionsBar>
      <FastField
        name={'entries'}
        items={items}
        shouldUpdate={entriesFieldShouldUpdate}
      >
        {({
          form: { values, setFieldValue },
          field: { value },
          meta: { error },
        }: FieldProps<any[], ReceiptFormValues>) => (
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
            taxRates={taxRates}
            isInclusiveTax={values.inclusiveExclusiveTax === TaxType.Inclusive}
          />
        )}
      </FastField>
    </x.div>
  );
}
