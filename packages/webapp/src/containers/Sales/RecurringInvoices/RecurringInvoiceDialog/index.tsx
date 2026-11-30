import React from 'react';
import { Dialog, DialogSuspense } from '@/components';
import withDialogRedux from '@/components/DialogReduxConnect';
import { compose } from '@/utils';

const RecurringInvoiceDialogContent = React.lazy(() =>
  import('./RecurringInvoiceDialogContent').then((m) => ({
    default: m.RecurringInvoiceDialogContent,
  })),
);

interface RecurringInvoiceDialogProps {
  dialogName: string;
  isOpen?: boolean;
  payload?: { mode?: 'create' | 'edit' };
}

/**
 * The schedule of a recurring invoice: "Make recurring" opens it to create
 * one from an invoice, and the recurring invoice drawer opens it to edit one.
 */
function RecurringInvoiceDialogRoot({
  dialogName,
  isOpen,
  payload,
}: RecurringInvoiceDialogProps) {
  return (
    <Dialog
      name={dialogName}
      isOpen={isOpen}
      payload={payload}
      title={
        payload?.mode === 'edit' ? 'Edit recurring invoice' : 'Make recurring'
      }
      canEscapeJeyClose={true}
      autoFocus={true}
      style={{ width: 560 }}
    >
      <DialogSuspense>
        <RecurringInvoiceDialogContent />
      </DialogSuspense>
    </Dialog>
  );
}

export const RecurringInvoiceDialog = compose(withDialogRedux())(
  RecurringInvoiceDialogRoot,
);
