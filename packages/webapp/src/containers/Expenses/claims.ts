import { usesSelfAssessment } from '@/components/Organization/businessType';
import { DialogsName } from '@/constants/dialogs';

/*
 * Mileage and use of home claims are expenses whose amount the server works
 * out (from the miles, or from the hours worked at home). They change only
 * through their own dialogs, never the generic expense form.
 */

type Maybe<T> = T | null | undefined;

type ClaimLike = {
  id?: number;
  useOfHomeMonth?: Maybe<string>;
  categories?: ReadonlyArray<object>;
};

export type ExpenseClaimKind = 'mileage' | 'use_of_home';

/**
 * Whether an expense is a mileage claim, a use of home claim, or neither.
 * @param {ClaimLike} expense
 * @returns {ExpenseClaimKind | null}
 */
export const expenseClaimKind = (
  expense: ClaimLike,
): ExpenseClaimKind | null => {
  if (expense.useOfHomeMonth) return 'use_of_home';
  const lines = (expense.categories ?? []) as Array<{
    allowanceType?: Maybe<string>;
  }>;
  if (lines.some((line) => !!line?.allowanceType)) {
    return 'mileage';
  }
  return null;
};

/**
 * The dialog that edits a claim, with its payload, or null for an ordinary
 * expense, which the expense form edits.
 * @param {ClaimLike} expense
 */
export const claimDialogFor = (
  expense: ClaimLike,
): { dialog: DialogsName; payload: { expenseId: number } } | null => {
  const kind = expenseClaimKind(expense);
  if (!kind) return null;

  return {
    dialog:
      kind === 'mileage'
        ? DialogsName.MileageExpenseForm
        : DialogsName.UseOfHomeExpenseForm,
    payload: { expenseId: expense.id as number },
  };
};

/**
 * Only sole traders and partnerships claim use of home at the flat rate.
 * @param {string} businessType
 * @returns {boolean}
 */
export const offersUseOfHome = (businessType: Maybe<string>): boolean =>
  usesSelfAssessment(businessType);
