import { Button, Intent } from '@blueprintjs/core';
import React from 'react';
import { useHistory } from 'react-router-dom';
import { EmptyStatus, Can } from '@/components';
import { SaleInvoiceAction, AbilitySubject } from '@/constants/abilityOption';

export function InvoicesEmptyStatus() {
  const history = useHistory();

  return (
    <EmptyStatus
      title="No invoices yet"
      description={
        <p>
          Create an invoice to record a sale and keep track of what is owed.
        </p>
      }
      action={
        <>
          <Can I={SaleInvoiceAction.Create} a={AbilitySubject.Invoice}>
            <Button
              intent={Intent.PRIMARY}
              large={true}
              onClick={() => {
                history.push('/invoices/new');
              }}
            >
              Create invoice
            </Button>
          </Can>
        </>
      }
    />
  );
}
