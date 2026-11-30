import { Currency } from '@bigcapital/sdk-ts';
import type {
  useCreateAccount,
  useEditAccount,
  useAccounts,
  useAccountsTypes,
  useAccount,
} from '@/hooks/query';

export interface AccountFormValues {
  accountType: string;
  parentAccountId: number | string | null;
  name: string;
  code: string;
  description: string;
  currencyCode: string;
  subaccount: boolean;
  /** The tax category key, or '' for none. */
  taxCategory: string;
  /** Report all the account's costs as disallowable. */
  disallowable: boolean;
  /** 0 to 100, or '' while the field is blank (100%). */
  businessUsePercent: number | string;
  [key: string]: unknown;
}

export interface AccountDialogPayload {
  action?: string;
  accountId?: number | null;
  accountType?: string;
  parentAccountId?: number | string;
  [key: string]: unknown;
}

export interface AccountDialogFieldsDisabled {
  accountType: boolean;
}

export type AccountDialogContextValue = {
  dialogName: string;
  payload: AccountDialogPayload;
  fieldsDisabled: AccountDialogFieldsDisabled;
  currencies: Currency[] | undefined;
  createAccountMutate: ReturnType<typeof useCreateAccount>['mutateAsync'];
  editAccountMutate: ReturnType<typeof useEditAccount>['mutateAsync'];
  accounts: ReturnType<typeof useAccounts>['data'];
  accountsTypes: ReturnType<typeof useAccountsTypes>['data'];
  account: ReturnType<typeof useAccount>['data'];
  isAccountsLoading: boolean;
  isCurrenciesLoading: boolean;
  isNewMode: boolean;
};
