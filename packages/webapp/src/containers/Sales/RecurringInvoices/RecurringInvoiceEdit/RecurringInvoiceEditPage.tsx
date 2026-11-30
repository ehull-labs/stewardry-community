import React from 'react';
import { useParams } from 'react-router-dom';
import { AutoExchangeRateProvider } from '@/containers/Entries/AutoExchangeProvider';
import { InvoiceFormPageContent } from '@/containers/Sales/Invoices/InvoiceForm/InvoiceFormPage';
import { InvoiceFormProvider } from '@/containers/Sales/Invoices/InvoiceForm/InvoiceFormProvider';

/**
 * Edits a recurring invoice's customer, lines and notes in the invoice form.
 * Its schedule is kept; the drawer's Edit schedule changes that.
 */
export function RecurringInvoiceEditPage() {
  const { id } = useParams<{ id: string }>();
  const profileId = parseInt(id, 10);

  return (
    <InvoiceFormProvider recurringProfileId={profileId}>
      <AutoExchangeRateProvider>
        <InvoiceFormPageContent />
      </AutoExchangeRateProvider>
    </InvoiceFormProvider>
  );
}
