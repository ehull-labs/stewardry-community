import { RadioGroup, Radio } from '@blueprintjs/core';
import { FastField } from 'formik';
import React from 'react';
import intl from 'react-intl-universal';
import { getSelectedReportBasis } from './accountingBasis';
import { useOrganizationAccountingBasis } from '@/hooks/query';
import { handleStringChange } from '@/utils';

interface RadiosAccountingBasisProps {
  key?: string;
  [key: string]: unknown;
}

/**
 * The cash/accrual choice on report headers. A report the reader has not
 * switched is read on the organisation's basis (Preferences, Accountant), so
 * that is the choice shown until they pick the other.
 */
export function RadiosAccountingBasis(props: RadiosAccountingBasisProps) {
  const { key = 'basis', ...rest } = props;
  const organisationBasis = useOrganizationAccountingBasis();

  return (
    <FastField name={'basis'}>
      {({ form: { setFieldValue }, field: { value } }: any) => (
        <RadioGroup
          inline={true}
          label={intl.get('accounting_basis')}
          name="basis"
          onChange={handleStringChange((value: string) => {
            setFieldValue(key, value);
          })}
          className={'radio-group---accounting-basis'}
          selectedValue={getSelectedReportBasis(value, organisationBasis)}
          {...rest}
        >
          <Radio label={intl.get('cash')} value="cash" />
          <Radio label={intl.get('accrual')} value="accrual" />
        </RadioGroup>
      )}
    </FastField>
  );
}
