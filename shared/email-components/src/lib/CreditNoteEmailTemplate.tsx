import { renderEmail } from './layout/SummaryBand';
import {
  BusinessEmailLayout,
  documentTotals,
  type BusinessBrandProps,
} from './layout/BusinessEmailLayout';
import { documentLineItems } from './layout/documentLines';

/**
 * Restyled with the other business emails. Nothing sends a credit note email
 * yet; this is ready for when something does.
 */
export interface CreditNoteEmailProps extends BusinessBrandProps {
  preview: string;

  creditNoteNumber?: string;
  creditNoteDate?: string;
  customerName?: string;
  message?: string;

  subtotal?: string;
  discount?: string;
  adjustment?: string;
  taxes?: Array<{ label: string; amount: string }>;
  total: string;

  viewButtonLabel?: string;
  viewButtonUrl?: string;

  items: Array<{ label: string; quantity: string; rate: string; total?: string }>;
}

export function CreditNoteEmailTemplate({
  creditNoteNumber = '',
  creditNoteDate,
  customerName,
  message,
  subtotal,
  discount,
  adjustment,
  taxes,
  total,
  viewButtonLabel = 'View credit note',
  viewButtonUrl,
  items,
  ...brand
}: CreditNoteEmailProps) {
  return (
    <BusinessEmailLayout
      {...brand}
      eyebrow={
        customerName
          ? `Credit note ${creditNoteNumber} for ${customerName}`
          : `Credit note ${creditNoteNumber}`
      }
      amount={total}
      subline="Credited to your account"
      button={{ label: viewButtonLabel, url: viewButtonUrl }}
      facts={[
        { label: 'Credit note', value: creditNoteNumber },
        creditNoteDate && { label: 'Date', value: creditNoteDate },
        customerName && { label: 'Credited to', value: customerName },
        { label: 'From', value: brand.companyName || '' },
      ]}
      message={message}
      items={documentLineItems(items)}
      totals={documentTotals({
        subtotal,
        discount,
        adjustment,
        taxes,
        total,
        totalLabel: 'Total credit',
      })}
    />
  );
}

export const renderCreditNoteEmailTemplate = (props: CreditNoteEmailProps) =>
  renderEmail(<CreditNoteEmailTemplate {...props} />);
