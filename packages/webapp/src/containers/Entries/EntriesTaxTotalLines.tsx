import { useFormikContext } from 'formik';
import React from 'react';
import { aggregateItemEntriesTaxRates } from './utils';
import { TotalLine, TotalLineBorderStyle } from '@/components';

type FormValues = { currencyCode: string; entries: unknown[] };

/**
 * The tax lines in a document form's totals, one per tax rate used.
 */
export function EntriesTaxTotalLines({ taxRates }: { taxRates: unknown[] }) {
  const { values } = useFormikContext<FormValues>();

  const taxEntries = React.useMemo(
    () =>
      aggregateItemEntriesTaxRates(
        values.currencyCode,
        taxRates,
        values.entries,
      ),
    [values.currencyCode, taxRates, values.entries],
  );
  return (
    <>
      {taxEntries.map(
        (tax: { label: string; taxAmountFormatted: string }, index: number) => (
          <TotalLine
            key={index}
            title={tax.label}
            value={tax.taxAmountFormatted}
            borderStyle={TotalLineBorderStyle.None}
          />
        ),
      )}
    </>
  );
}
