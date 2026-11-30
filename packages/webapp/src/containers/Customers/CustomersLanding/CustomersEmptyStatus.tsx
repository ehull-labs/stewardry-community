import { Button, Intent } from '@blueprintjs/core';
import { useHistory } from 'react-router-dom';
import { Can, EmptyStatus } from '@/components';
import { AbilitySubject, CustomerAction } from '@/constants/abilityOption';

export function CustomersEmptyStatus() {
  const history = useHistory();

  return (
    <EmptyStatus
      title="No customers yet"
      description={
        <p>
          Add a customer to keep their contact details and invoices together.
        </p>
      }
      action={
        <>
          <Can I={CustomerAction.Create} a={AbilitySubject.Customer}>
            <Button
              intent={Intent.PRIMARY}
              large={true}
              onClick={() => {
                history.push('/customers/new');
              }}
            >
              Add customer
            </Button>
          </Can>
        </>
      }
    />
  );
}
