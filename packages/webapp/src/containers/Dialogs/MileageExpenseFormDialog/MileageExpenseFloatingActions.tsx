import { Button, Classes, Intent } from '@blueprintjs/core';
import { useFormikContext } from 'formik';
import { useMileageExpenseFormContext } from './MileageExpenseFormProvider';
import type { MileageExpenseFormValues } from './types';
import { FormattedMessage as T } from '@/components';
import { useDialogActions } from '@/hooks/state/dashboard';

export function MileageExpenseFloatingActions() {
  const { isSubmitting } = useFormikContext<MileageExpenseFormValues>();
  const { dialogName } = useMileageExpenseFormContext();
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
          <T id={'mileage.action.save'} />
        </Button>
      </div>
    </div>
  );
}
