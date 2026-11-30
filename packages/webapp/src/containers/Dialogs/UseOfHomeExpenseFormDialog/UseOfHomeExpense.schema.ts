import intl from 'react-intl-universal';
import * as Yup from 'yup';
import { DATATYPES_LENGTH } from '@/constants/dataTypes';

export const UseOfHomeExpenseFormSchema = Yup.object().shape({
  month: Yup.string()
    .matches(/^\d{4}-\d{2}$/)
    .required()
    .label(intl.get('use_of_home.label.month')),
  hours: Yup.number()
    .typeError(intl.get('use_of_home.validation.hours'))
    .integer(intl.get('use_of_home.validation.hours'))
    .min(0, intl.get('use_of_home.validation.hours'))
    .required()
    .label(intl.get('use_of_home.label.hours')),
  paymentAccountId: Yup.number()
    .required()
    .label(intl.get('use_of_home.label.paid_from')),
  description: Yup.string()
    .trim()
    .max(DATATYPES_LENGTH.TEXT)
    .nullable()
    .label(intl.get('description')),
  referenceNo: Yup.string().max(DATATYPES_LENGTH.STRING).nullable(),
  branchId: Yup.mixed().nullable(),
  publish: Yup.boolean(),
});
