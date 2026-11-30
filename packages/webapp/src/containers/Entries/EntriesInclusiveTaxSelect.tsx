import { useFormikContext } from 'formik';
import styled from 'styled-components';
import { assignEntriesTaxAmount } from './utils';
import { FFormGroup, FSelect } from '@/components';
import { InclusiveTaxOptions } from '@/constants/InclusiveTaxOptions';
import { TaxType } from '@/interfaces/TaxRates';

type InclusiveTaxOption = { key: string; label: string };
type FormValues = { entries: unknown[] };

/**
 * Select of whether a document form's amounts include tax. Reworks the tax of
 * the lines when it changes.
 */
export function EntriesInclusiveTaxSelect() {
  const { values, setFieldValue } = useFormikContext<FormValues>();

  const handleItemSelect = (item: InclusiveTaxOption) => {
    setFieldValue('inclusiveExclusiveTax', item.key);
    setFieldValue(
      'entries',
      assignEntriesTaxAmount(item.key === TaxType.Inclusive)(values.entries),
    );
  };

  return (
    <InclusiveFormGroup
      name={'inclusiveExclusiveTax'}
      label={'Amounts are'}
      inline={true}
    >
      <FSelect
        name={'inclusiveExclusiveTax'}
        items={InclusiveTaxOptions}
        textAccessor={'label'}
        labelAccessor={() => ''}
        valueAccessor={'key'}
        popoverProps={{ minimal: true, usePortal: true, inline: false }}
        buttonProps={{ small: true }}
        onItemSelect={handleItemSelect}
        filterable={false}
      />
    </InclusiveFormGroup>
  );
}

const InclusiveFormGroup = styled(FFormGroup)`
  margin-left: auto;
`;
