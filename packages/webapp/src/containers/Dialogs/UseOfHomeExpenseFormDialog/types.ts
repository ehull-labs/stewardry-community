import type {
  UseOfHomeExpenseBody,
  UseOfHomeQuoteResponse,
} from '@/hooks/query/expenses';

export type UseOfHomeExpenseFormValues = {
  /** The claim month, `YYYY-MM`. */
  month: string;
  hours: string | number;
  paymentAccountId: string | number;
  description: string;
  referenceNo: string;
  branchId: string | number;
  publish: boolean;
};

export type UseOfHomeExpenseRequest = UseOfHomeExpenseBody;
export type UseOfHomeQuote = UseOfHomeQuoteResponse;
