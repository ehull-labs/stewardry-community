import { ACCOUNT_TYPE } from '@/constants';

// Matches the server: an expense can also be met by the owner personally
// (equity) or owed to a director (a loan account liability).
export const SUPPORTED_EXPENSE_PAYMENT_ACCOUNT_TYPES = [
  ACCOUNT_TYPE.CASH,
  ACCOUNT_TYPE.BANK,
  ACCOUNT_TYPE.CREDIT_CARD,
  ACCOUNT_TYPE.OTHER_CURRENT_ASSET,
  ACCOUNT_TYPE.NON_CURRENT_ASSET,
  ACCOUNT_TYPE.FIXED_ASSET,
  ACCOUNT_TYPE.EQUITY,
  ACCOUNT_TYPE.OTHER_CURRENT_LIABILITY,
  ACCOUNT_TYPE.LOGN_TERM_LIABILITY,
];
