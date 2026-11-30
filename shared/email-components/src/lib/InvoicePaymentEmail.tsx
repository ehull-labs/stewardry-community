import { renderEmail } from './layout/SummaryBand';
import {
  BusinessEmailLayout,
  documentTotals,
} from './layout/BusinessEmailLayout';
import { documentLineItems } from './layout/documentLines';
export interface InvoicePaymentEmailProps {
  preview: string;

  // # Business
  companyName?: string;
  /** Usually `cid:<content id>`; absent → the business name as a wordmark. */
  companyLogoUri?: string;
  /** One line, e.g. "12 High Street, Leeds LS1 4AB"; omitted when unset. */
  companyAddress?: string;
  primaryColor?: string;

  // # Invoice
  invoiceNumber: string;
  issueDate?: string;
  dueDate: string;
  customerName?: string;
  invoiceMessage: string;

  // # Totals
  subtotal: string;
  discount?: string;
  adjustment?: string;
  taxes?: Array<{ label: string; amount: string }>;
  total: string;
  dueAmount: string;

  // # Button
  viewInvoiceButtonLabel?: string;
  viewInvoiceButtonUrl: string;

  // # Items
  items: Array<{ label: string; quantity: string; rate: string; total?: string }>;

  /** Kept for callers built against the old template; the band shows the amount due. */
  invoiceAmount?: string;
}

export function InvoicePaymentEmail({
  invoiceNumber,
  issueDate,
  dueDate,
  customerName,
  invoiceMessage,
  subtotal,
  discount,
  adjustment,
  taxes,
  total,
  dueAmount,
  viewInvoiceButtonLabel = 'View and pay invoice',
  viewInvoiceButtonUrl,
  items,
  ...brand
}: InvoicePaymentEmailProps) {
  const totals = documentTotals({ subtotal, discount, adjustment, taxes, total });
  if (dueAmount !== total) {
    totals.push({ label: 'Amount due', value: dueAmount, strong: true });
  }
  return (
    <BusinessEmailLayout
      {...brand}
      eyebrow={
        customerName
          ? `Invoice ${invoiceNumber} for ${customerName}`
          : `Invoice ${invoiceNumber}`
      }
      amount={dueAmount}
      subline={`Due ${dueDate}`}
      button={{ label: viewInvoiceButtonLabel, url: viewInvoiceButtonUrl }}
      facts={[
        { label: 'Invoice', value: invoiceNumber },
        issueDate && { label: 'Issued', value: issueDate },
        customerName && { label: 'Billed to', value: customerName },
        { label: 'From', value: brand.companyName || '' },
      ]}
      message={invoiceMessage}
      items={documentLineItems(items)}
      totals={totals}
    />
  );
}

export const renderInvoicePaymentEmail = (props: InvoicePaymentEmailProps) =>
  renderEmail(<InvoicePaymentEmail {...props} />);
