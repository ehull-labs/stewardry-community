export interface AccountantFormValues {
  organization: {
    accountingBasis: string;
  };
  accounts: {
    accountCodeRequired: boolean;
    accountCodeUnique: boolean;
  };
  billPayments: {
    withdrawalAccount: string;
  };
  sales: {
    // The income account free-text lines are booked to by default.
    defaultIncomeAccount: string;
  };
  paymentReceives: {
    preferredDepositAccount: string;
    preferredAdvanceDeposit: string;
  };
}
