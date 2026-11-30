import type {
  CreateMileageExpenseBody,
  MileageQuoteResponse,
} from '@/hooks/query/expenses';

export const VEHICLE_TYPES = ['car_van', 'motorcycle', 'bicycle'] as const;
export type MileageVehicleType = (typeof VEHICLE_TYPES)[number];

export type MileageExpenseRequest = CreateMileageExpenseBody;
export type MileageQuote = MileageQuoteResponse;

export type MileageExpenseFormValues = {
  paymentDate: string;
  vehicleType: MileageVehicleType | '';
  miles: string | number;
  expenseAccountId: string | number;
  paymentAccountId: string | number;
  description: string;
  referenceNo: string;
  branchId: string | number;
  publish: boolean;
};

export type MileageExpenseFormContextValue = {
  dialogName: string;
  accounts: Record<string, any>[];
  branches: Record<string, any>[];
  isBranchesSuccess: boolean;
  createMileageExpenseMutate: (
    values: MileageExpenseRequest,
  ) => Promise<unknown>;
  editMileageExpenseMutate: (
    args: [number, MileageExpenseRequest],
  ) => Promise<unknown>;
  /** The mileage claim being edited, if any. */
  expenseId?: number;
  expense?: Record<string, any>;
};
