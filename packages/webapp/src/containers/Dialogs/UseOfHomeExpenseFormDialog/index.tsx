import React, { lazy } from 'react';
import type { DialogBaseProps } from '@/components/DialogReduxConnect';
import { Dialog, DialogSuspense, FormattedMessage as T } from '@/components';
import withDialogRedux from '@/components/DialogReduxConnect';
import { compose } from '@/utils';

const UseOfHomeExpenseFormDialogContent = lazy(() =>
  import('./UseOfHomeExpenseFormDialogContent').then((m) => ({
    default: m.UseOfHomeExpenseFormDialogContent,
  })),
);

interface UseOfHomeExpenseFormDialogProps extends DialogBaseProps {
  dialogName: string;
}

/**
 * Claims a month's use of home at the HMRC flat rate as an expense, or,
 * given an expense id, changes a claim already made.
 */
function UseOfHomeExpenseFormDialog({
  dialogName,
  isOpen,
  payload,
}: UseOfHomeExpenseFormDialogProps): React.ReactElement {
  const expenseId = payload?.expenseId as number | undefined;

  return (
    <Dialog
      name={dialogName}
      title={
        <T
          id={
            expenseId
              ? 'use_of_home.dialog.title_edit'
              : 'use_of_home.dialog.title'
          }
        />
      }
      isOpen={isOpen}
      autoFocus={true}
      canEscapeKeyClose={true}
      style={{ width: 600 }}
    >
      <DialogSuspense>
        <UseOfHomeExpenseFormDialogContent
          dialogName={dialogName}
          expenseId={expenseId}
        />
      </DialogSuspense>
    </Dialog>
  );
}

export const index = compose(withDialogRedux())(UseOfHomeExpenseFormDialog);
