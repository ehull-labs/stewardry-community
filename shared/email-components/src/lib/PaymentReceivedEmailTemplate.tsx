import { renderEmail } from './layout/SummaryBand';
import {
  BusinessEmailLayout,
  type BusinessBrandProps,
} from './layout/BusinessEmailLayout';

export interface PaymentReceivedEmailTemplateProps extends BusinessBrandProps {
  preview: string;

  paymentNumber?: string;
  paymentDate?: string;
  customerName?: string;
  message?: string;

  total: string;

  /** The invoices this payment settled, with the amount applied to each. */
  items: Array<{ label: string; total: string }>;
}

export function PaymentReceivedEmailTemplate({
  paymentNumber = '',
  paymentDate,
  customerName,
  message,
  total,
  items,
  ...brand
}: PaymentReceivedEmailTemplateProps) {
  return (
    <BusinessEmailLayout
      {...brand}
      eyebrow={
        customerName
          ? `Payment received from ${customerName}`
          : 'Payment received'
      }
      amount={total}
      subline={paymentDate ? `Received ${paymentDate}, thank you` : 'Thank you'}
      facts={[
        { label: 'Reference', value: paymentNumber },
        paymentDate && { label: 'Date', value: paymentDate },
        customerName && { label: 'Paid by', value: customerName },
        { label: 'Paid to', value: brand.companyName || '' },
      ]}
      message={message}
      items={items.map((item) => ({
        label: `Invoice ${item.label}`,
        amount: item.total,
      }))}
      totals={[{ label: 'Total paid', value: total, strong: true }]}
    />
  );
}

export const renderPaymentReceivedEmailTemplate = (
  props: PaymentReceivedEmailTemplateProps,
) => renderEmail(<PaymentReceivedEmailTemplate {...props} />);
