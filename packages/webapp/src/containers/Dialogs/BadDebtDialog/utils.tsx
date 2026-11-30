import { Intent } from '@blueprintjs/core';
import intl from 'react-intl-universal';
import { AppToaster } from '@/components';

interface ResponseError {
  type: string;
}

interface TransformErrorsArgs {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  setErrors: any;
}

/**
 * Transformes the response errors types.
 */
export const transformErrors = (
  errors: ResponseError[],
  { setErrors }: TransformErrorsArgs,
) => {
  if (errors.some(({ type }) => type === 'WRITEOFF_DATE_BEFORE_INVOICE_DATE')) {
    setErrors({
      date: intl.get('bad_debt.dialog.date_before_invoice_date'),
    });
  }
  if (errors.some(({ type }) => type === 'SALE_INVOICE_ALREADY_WRITTEN_OFF')) {
    AppToaster.show({
      message: 'SALE_INVOICE_ALREADY_WRITTEN_OFF',
      // message: intl.get(''),
      intent: Intent.DANGER,
    });
  }
};
