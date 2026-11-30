import { Button, Classes, Intent } from '@blueprintjs/core';
import { useFormikContext } from 'formik';
import { useUseOfHomeExpenseFormContext } from './UseOfHomeExpenseFormProvider';
import type { UseOfHomeExpenseFormValues } from './types';
import { FormattedMessage as T } from '@/components';
import { useDialogActions } from '@/hooks/state/dashboard';

export function UseOfHomeExpenseFloatingActions() {
  const { isSubmitting } = useFormikContext<UseOfHomeExpenseFormValues>();
  const { dialogName } = useUseOfHomeExpenseFormContext();
  const { closeDialog } = useDialogActions();

  return (
    <div className={Classes.DIALOG_FOOTER}>
      <div className={Classes.DIALOG_FOOTER_ACTIONS}>
        <Button
          onClick={() => closeDialog(dialogName)}
          style={{ minWidth: '75px' }}
        >
          <T id={'cancel'} />
        </Button>
        <Button
          intent={Intent.PRIMARY}
          loading={isSubmitting}
          style={{ minWidth: '75px' }}
          type="submit"
        >
          <T id={'use_of_home.action.save'} />
        </Button>
      </div>
    </div>
  );
}
