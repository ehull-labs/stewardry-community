import intl from 'react-intl-universal';
import * as Yup from 'yup';
import { VEHICLE_TYPES } from './types';
import { DATATYPES_LENGTH } from '@/constants/dataTypes';

export const MileageExpenseFormSchema = Yup.object().shape({
  paymentDate: Yup.date().required().label(intl.get('mileage.label.date')),
  vehicleType: Yup.string()
    .oneOf([...VEHICLE_TYPES])
    .required()
    .label(intl.get('mileage.label.vehicle')),
  miles: Yup.number()
    .typeError(intl.get('mileage.validation.miles'))
    .positive(intl.get('mileage.validation.miles'))
    .required()
    .label(intl.get('mileage.label.miles')),
  expenseAccountId: Yup.number()
    .required()
    .label(intl.get('mileage.label.expense_account')),
  paymentAccountId: Yup.number()
    .required()
    .label(intl.get('mileage.label.paid_from')),
  description: Yup.string()
    .trim()
    .max(DATATYPES_LENGTH.TEXT)
    .nullable()
    .label(intl.get('description')),
  referenceNo: Yup.string().max(DATATYPES_LENGTH.STRING).nullable(),
  branchId: Yup.mixed().nullable(),
  publish: Yup.boolean(),
});
