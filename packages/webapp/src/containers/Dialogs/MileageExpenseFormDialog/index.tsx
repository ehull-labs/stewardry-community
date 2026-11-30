import React, { lazy } from 'react';
import type { DialogBaseProps } from '@/components/DialogReduxConnect';
import { Dialog, DialogSuspense, FormattedMessage as T } from '@/components';
import withDialogRedux from '@/components/DialogReduxConnect';
import { compose } from '@/utils';

const MileageExpenseFormDialogContent = lazy(() =>
  import('./MileageExpenseFormDialogContent').then((m) => ({
    default: m.MileageExpenseFormDialogContent,
  })),
);

interface MileageExpenseFormDialogProps extends DialogBaseProps {
  dialogName: string;
}

/**
 * Records a business journey at the HMRC flat rate as an expense, or, given
 * an expense id, changes a mileage claim already recorded.
 */
function MileageExpenseFormDialog({
  dialogName,
  isOpen,
  payload,
}: MileageExpenseFormDialogProps): React.ReactElement {
  const expenseId = payload?.expenseId as number | undefined;

  return (
    <Dialog
      name={dialogName}
      title={
        <T
          id={expenseId ? 'mileage.dialog.title_edit' : 'mileage.dialog.title'}
        />
      }
      isOpen={isOpen}
      autoFocus={true}
      canEscapeKeyClose={true}
      style={{ width: 640 }}
    >
      <DialogSuspense>
        <MileageExpenseFormDialogContent
          dialogName={dialogName}
          expenseId={expenseId}
        />
      </DialogSuspense>
    </Dialog>
  );
}

export const index = compose(withDialogRedux())(MileageExpenseFormDialog);
export const MileageExpenseFormDialogConnected = index;
