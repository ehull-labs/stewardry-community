import { renderEmail } from './layout/SummaryBand';
import {
  BusinessEmailLayout,
  documentTotals,
  type BusinessBrandProps,
} from './layout/BusinessEmailLayout';
import { documentLineItems } from './layout/documentLines';

export interface ReceiptEmailTemplateProps extends BusinessBrandProps {
  preview: string;

  receiptNumber?: string;
  receiptDate?: string;
  customerName?: string;
  message?: string;

  subtotal?: string;
  discount?: string;
  adjustment?: string;
  taxes?: Array<{ label: string; amount: string }>;
  total: string;

  items: Array<{ label: string; quantity: string; rate: string; total?: string }>;
}

export function ReceiptEmailTemplate({
  receiptNumber = '',
  receiptDate,
  customerName,
  message,
  subtotal,
  discount,
  adjustment,
  taxes,
  total,
  items,
  ...brand
}: ReceiptEmailTemplateProps) {
  return (
    <BusinessEmailLayout
      {...brand}
      eyebrow={
        customerName
          ? `Receipt ${receiptNumber} for ${customerName}`
          : `Receipt ${receiptNumber}`
      }
      amount={total}
      subline={receiptDate ? `Paid ${receiptDate}` : 'Paid, thank you'}
      facts={[
        { label: 'Receipt', value: receiptNumber },
        receiptDate && { label: 'Date', value: receiptDate },
        customerName && { label: 'Paid by', value: customerName },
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
        totalLabel: 'Total paid',
      })}
    />
  );
}

export const renderReceiptEmailTemplate = (props: ReceiptEmailTemplateProps) =>
  renderEmail(<ReceiptEmailTemplate {...props} />);
