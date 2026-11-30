import moment from 'moment';
import intl from 'react-intl-universal';
import {
  VEHICLE_TYPES,
  type MileageExpenseFormValues,
  type MileageExpenseRequest,
  type MileageVehicleType,
} from './types';

/**
 * The vehicle choices, labelled in the user's language. The server is the
 * source of truth for the amount; the rate text only describes the choice.
 */
export const getVehicleTypeOptions = () =>
  VEHICLE_TYPES.map((key) => ({
    key,
    name: intl.get(`mileage.vehicle.${key}`),
    rateLabel: intl.get(`mileage.rate.${key}`),
  }));

export const defaultMileageExpense: MileageExpenseFormValues = {
  paymentDate: moment(new Date()).format('YYYY-MM-DD'),
  vehicleType: 'car_van',
  miles: '',
  expenseAccountId: '',
  paymentAccountId: '',
  description: '',
  referenceNo: '',
  branchId: '',
  publish: true,
};

const blank = (value: unknown) =>
  value === '' || value === null || value === undefined;

/**
 * The form values as the mileage endpoint takes them.
 */
export const transformMileageFormToRequest = (
  values: MileageExpenseFormValues,
): MileageExpenseRequest => ({
  paymentDate: values.paymentDate,
  vehicleType: values.vehicleType as MileageVehicleType,
  miles: Number(values.miles),
  expenseAccountId: Number(values.expenseAccountId),
  paymentAccountId: Number(values.paymentAccountId),
  ...(blank(values.description) ? {} : { description: values.description }),
  ...(blank(values.referenceNo) ? {} : { referenceNo: values.referenceNo }),
  ...(blank(values.branchId) ? {} : { branchId: Number(values.branchId) }),
  publish: Boolean(values.publish),
});

// What the server writes when the user leaves the description blank, e.g.
// `Mileage: 100 miles by car or van`. Left blank on edit so it is written
// again for the new miles.
const SERVER_DESCRIPTION = /^Mileage: [\d.]+ miles by /;

type StoredMileageClaim = {
  id?: number;
  paymentDate: string;
  paymentAccountId: number;
  description?: string | null;
  referenceNo?: string | null;
  branchId?: number | null;
  isPublished?: boolean;
  categories: Array<{
    expenseAccountId: number;
    allowanceType?: string | null;
    quantity?: number | string | null;
    unitRate?: number | string | null;
  }>;
};

/**
 * The form values for editing a stored mileage claim: its rate band lines
 * become one journey again.
 */
export const transformExpenseToMileageForm = (
  expense: StoredMileageClaim,
): MileageExpenseFormValues => {
  const lines = expense.categories ?? [];
  const miles = lines.reduce(
    (sum, line) => sum + Number(line.quantity || 0),
    0,
  );
  const description = expense.description ?? '';

  return {
    paymentDate: moment(expense.paymentDate).format('YYYY-MM-DD'),
    vehicleType: (lines[0]?.allowanceType as MileageVehicleType) ?? '',
    miles: Math.round(miles * 1000) / 1000,
    expenseAccountId: lines[0]?.expenseAccountId ?? '',
    paymentAccountId: expense.paymentAccountId,
    description: SERVER_DESCRIPTION.test(description) ? '' : description,
    referenceNo: expense.referenceNo ?? '',
    branchId: expense.branchId ?? '',
    publish: Boolean(expense.isPublished),
  };
};
