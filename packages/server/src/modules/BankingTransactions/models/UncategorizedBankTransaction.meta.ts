export const UncategorizedBankTransactionMeta = {
  defaultFilterField: 'createdAt',
  defaultSort: {
    sortOrder: 'DESC',
    sortField: 'created_at',
  },
  importable: true,
  fields: {
    date: {
      name: 'Date',
      column: 'date',
      fieldType: 'date',
    },
    payee: {
      name: 'Payee',
      column: 'payee',
      fieldType: 'text',
    },
    description: {
      name: 'Description',
      column: 'description',
      fieldType: 'text',
    },
    referenceNo: {
      name: 'Reference No.',
      column: 'reference_no',
      fieldType: 'text',
    },
    amount: {
      name: 'Amount',
      column: 'Amount',
      fieldType: 'numeric',
      required: true,
    },
    account: {
      name: 'Account',
      column: 'account_id',
      fieldType: 'relation',
      to: { model: 'Account', to: 'id' },
    },
    createdAt: {
      name: 'Created At',
      column: 'createdAt',
      fieldType: 'date',
      importable: false,
    },
  },
  fields2: {
    date: {
      name: 'Date',
      fieldType: 'date',
      required: true,
    },
    payee: {
      name: 'Payee',
      fieldType: 'text',
    },
    description: {
      name: 'Description',
      fieldType: 'text',
    },
    referenceNo: {
      name: 'Reference No.',
      fieldType: 'text',
    },
    /*
     * The money columns are declared as text so the sheet value reaches the
     * importable untouched; UncategorizedTransactionsImportable.transform
     * parses "£1,234.56", "(12.50)" or "12.50 DR" and derives the signed
     * amount (positive = money in) from either Amount or Paid in / Paid out.
     */
    amount: {
      name: 'Amount',
      fieldType: 'text',
      importHint: 'bank_transaction.field.amount_hint',
    },
    paidIn: {
      name: 'Paid in',
      fieldType: 'text',
      importHint: 'bank_transaction.field.paid_in_hint',
    },
    paidOut: {
      name: 'Paid out',
      fieldType: 'text',
      importHint: 'bank_transaction.field.paid_out_hint',
    },
    fitId: {
      name: 'FITID',
      fieldType: 'text',
      importHint: 'bank_transaction.field.fit_id_hint',
    },
    currencyCode: {
      name: 'Currency',
      fieldType: 'text',
      importHint: 'bank_transaction.field.currency_hint',
    },
    statementType: {
      name: 'Type',
      fieldType: 'text',
      importHint: 'bank_transaction.field.statement_type_hint',
    },
    /*
     * Never stored: the preview checks that each line moves the running
     * balance by its own amount, to find a line missing from or repeated in
     * the file.
     */
    balance: {
      name: 'Balance',
      fieldType: 'text',
      importHint: 'bank_transaction.field.balance_hint',
    },
  },
};
