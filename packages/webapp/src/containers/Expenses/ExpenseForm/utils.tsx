import { Intent } from '@blueprintjs/core';
import { useFormikContext } from 'formik';
import { first, sumBy } from 'lodash';
import moment from 'moment';
import * as R from 'ramda';
import React from 'react';
import intl from 'react-intl-universal';
import { useExpenseFormContext } from './ExpenseFormPageProvider';
import { expenseTaxAmount, expenseTotal } from './expenseTax';
import type {
  ExpenseEntry,
  ExpenseErrorResponse,
  ExpenseFormValues,
} from './types';
import type { Expense } from '@bigcapital/sdk-ts';
import { AppToaster } from '@/components';
import {
  transformAttachmentsToForm,
  transformAttachmentsToRequest,
} from '@/containers/Attachments/utils';
import { useCurrentOrganizationBaseCurrency } from '@/hooks/query';
import { TaxType } from '@/interfaces/TaxRates';
import {
  defaultFastFieldShouldUpdate,
  transformToForm,
  repeatValue,
  ensureEntriesHasEmptyLine,
  orderingLinesIndexes,
  formattedAmount,
} from '@/utils';

const ERROR = {
  EXPENSE_ALREADY_PUBLISHED: 'EXPENSE.ALREADY.PUBLISHED',
  ENTRIES_ALLOCATED_COST_COULD_NOT_DELETED:
    'ENTRIES_ALLOCATED_COST_COULD_NOT_DELETED',
  EXPENSE_IS_MILEAGE_CLAIM: 'EXPENSE_IS_MILEAGE_CLAIM',
  EXPENSE_IS_USE_OF_HOME_CLAIM: 'EXPENSE_IS_USE_OF_HOME_CLAIM',
};

export const MIN_LINES_NUMBER = 1;

export const defaultExpenseEntry: ExpenseEntry = {
  amount: '',
  expenseAccountId: '',
  description: '',
  landedCost: 0,
  projectId: '',
  taxRateId: '',
};

export const defaultExpense: ExpenseFormValues = {
  paymentAccountId: '',
  payeeId: null,
  paymentDate: moment(new Date()).format('YYYY-MM-DD'),
  description: '',
  referenceNo: '',
  currencyCode: '',
  publish: '',
  branchId: '',
  exchangeRate: 1,
  inclusiveExclusiveTax: TaxType.Exclusive,
  categories: [...repeatValue(defaultExpenseEntry, MIN_LINES_NUMBER)],
  attachments: [],
};

/**
 * Transform API errors in toasts messages.
 */
export const transformErrors = (
  errors: ExpenseErrorResponse[],
  { setErrors }: { setErrors: (errors: any) => void },
) => {
  const hasError = (errorType: string) =>
    errors.some((e) => e.type === errorType);

  if (hasError(ERROR.EXPENSE_ALREADY_PUBLISHED)) {
    setErrors(
      AppToaster.show({
        message: intl.get('the_expense_is_already_published'),
      }),
    );
  }
  if (hasError(ERROR.ENTRIES_ALLOCATED_COST_COULD_NOT_DELETED)) {
    setErrors(
      AppToaster.show({
        intent: Intent.DANGER,
        message: 'ENTRIES_ALLOCATED_COST_COULD_NOT_DELETED',
      }),
    );
  }
  if (hasError(ERROR.EXPENSE_IS_MILEAGE_CLAIM)) {
    AppToaster.show({
      intent: Intent.DANGER,
      message: intl.get('expense.error.mileage_claim'),
    });
  }
  if (hasError(ERROR.EXPENSE_IS_USE_OF_HOME_CLAIM)) {
    AppToaster.show({
      intent: Intent.DANGER,
      message: intl.get('expense.error.use_of_home_claim'),
    });
  }
};

/**
 * Transformes the expense to form initial values in edit mode.
 */
export const transformToEditForm = (
  expense: Expense,
  defaultValues: ExpenseFormValues,
  linesNumber = MIN_LINES_NUMBER,
): ExpenseFormValues => {
  const expenseEntry = defaultValues.categories[0];
  const initialEntries = [
    ...expense.categories.map((category) => ({
      ...transformToForm(category, expenseEntry),
    })),
    ...repeatValue(
      expenseEntry,
      Math.max(linesNumber - expense.categories.length, 0),
    ),
  ];
  const categories = R.compose(
    ensureEntriesHasEmptyLine(MIN_LINES_NUMBER, expenseEntry),
  )(initialEntries) as unknown as ExpenseEntry[];

  const attachments = transformAttachmentsToForm(expense);

  return {
    ...transformToForm(expense, defaultValues),
    // Not in the generated SDK types until they are next regenerated.
    inclusiveExclusiveTax: (expense as Expense & { isInclusiveTax?: boolean })
      .isInclusiveTax
      ? TaxType.Inclusive
      : TaxType.Exclusive,
    categories,
    attachments,
  } as ExpenseFormValues;
};

/**
 * Detarmine cusotmers fast-field should update.
 */
export const customersFieldShouldUpdate = (newProps: any, oldProps: any) => {
  return (
    newProps.shouldUpdateDeps.items !== oldProps.shouldUpdateDeps.items ||
    defaultFastFieldShouldUpdate(newProps, oldProps)
  );
};

/**
 * Detarmine accounts fast-field should update.
 */
export const accountsFieldShouldUpdate = (newProps: any, oldProps: any) => {
  return (
    newProps.items !== oldProps.items ||
    defaultFastFieldShouldUpdate(newProps, oldProps)
  );
};

/**
 * Filter expense entries that has no amount or expense account.
 */
export const filterNonZeroEntries = (categories: ExpenseEntry[]) => {
  return categories.filter(
    (category) => category.amount && category.expenseAccountId,
  );
};

/**
 * Transformes the form values to request body.
 */
export const transformFormValuesToRequest = (values: ExpenseFormValues) => {
  const categories = filterNonZeroEntries(values.categories);
  const attachments = transformAttachmentsToRequest(values);
  const { inclusiveExclusiveTax, ...rest } = values;

  return {
    ...rest,
    isInclusiveTax: inclusiveExclusiveTax === TaxType.Inclusive,
    categories: R.compose(orderingLinesIndexes)(categories),
    attachments,
  };
};

export const useSetPrimaryBranchToForm = () => {
  const { setFieldValue } = useFormikContext<ExpenseFormValues>();
  const { branches, isBranchesSuccess, isNewMode } = useExpenseFormContext();

  React.useEffect(() => {
    if (isBranchesSuccess && isNewMode) {
      const primaryBranch = branches.find((b) => b.primary) || first(branches);

      if (primaryBranch) {
        setFieldValue('branchId', primaryBranch.id);
      }
    }
  }, [isBranchesSuccess, setFieldValue, branches, isNewMode]);
};

/**
 * Retrieves the expense subtotal.
 * @returns {number}
 */
export const useExpenseSubtotal = () => {
  const {
    values: { categories },
  } = useFormikContext<ExpenseFormValues>();

  return React.useMemo(() => sumBy(categories, 'amount'), [categories]);
};

/**
 * Retrieves the expense subtotal formatted.
 * @returns {string}
 */
export const useExpenseSubtotalFormatted = () => {
  const subtotal = useExpenseSubtotal();
  const {
    values: { currencyCode },
  } = useFormikContext<ExpenseFormValues>();

  return formattedAmount(subtotal, currencyCode);
};

/**
 * Retrieves the expense total.
 * @returns {number}
 */
export const useExpenseTotal = () => {
  const { values } = useFormikContext<ExpenseFormValues>();
  const { taxRates } = useExpenseFormContext();

  return React.useMemo(
    () =>
      expenseTotal(
        values.categories,
        taxRates,
        values.inclusiveExclusiveTax === TaxType.Inclusive,
      ),
    [values.categories, values.inclusiveExclusiveTax, taxRates],
  );
};

/**
 * Retrieves the expense tax amount formatted.
 * @returns {string}
 */
export const useExpenseTaxFormatted = () => {
  const { values } = useFormikContext<ExpenseFormValues>();
  const { taxRates } = useExpenseFormContext();

  return formattedAmount(
    expenseTaxAmount(
      values.categories,
      taxRates,
      values.inclusiveExclusiveTax === TaxType.Inclusive,
    ),
    values.currencyCode,
  );
};

/**
 * Retrieves the expense total formatted.
 * @returns {string}
 */
export const useExpenseTotalFormatted = () => {
  const total = useExpenseTotal();
  const {
    values: { currencyCode },
  } = useFormikContext<ExpenseFormValues>();

  return formattedAmount(total, currencyCode);
};

/**
 * Detarmines whether the expenses has foreign .
 * @returns {boolean}
 */
export const useExpensesIsForeign = () => {
  const { values } = useFormikContext<ExpenseFormValues>();
  const baseCurrency = useCurrentOrganizationBaseCurrency();

  const isForeignExpenses = React.useMemo(
    () => values.currencyCode !== baseCurrency,
    [values.currencyCode, baseCurrency],
  );
  return isForeignExpenses;
};
