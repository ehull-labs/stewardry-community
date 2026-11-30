import { renderEmail } from './layout/SummaryBand';
import {
  BusinessEmailLayout,
  documentTotals,
  type BusinessBrandProps,
} from './layout/BusinessEmailLayout';
import { documentLineItems } from './layout/documentLines';

export interface EstimatePaymentEmailProps extends BusinessBrandProps {
  preview: string;

  estimateNumber?: string;
  estimateDate?: string;
  expirationDate?: string;
  customerName?: string;
  message?: string;

  subtotal?: string;
  discount?: string;
  adjustment?: string;
  taxes?: Array<{ label: string; amount: string }>;
  total: string;

  viewEstimateButtonLabel?: string;
  viewEstimateButtonUrl?: string;

  items: Array<{ label: string; quantity: string; rate: string; total?: string }>;
}

export function EstimatePaymentEmail({
  estimateNumber = '',
  estimateDate,
  expirationDate,
  customerName,
  message,
  subtotal,
  discount,
  adjustment,
  taxes,
  total,
  viewEstimateButtonLabel = 'Approve or view quote',
  viewEstimateButtonUrl,
  items,
  ...brand
}: EstimatePaymentEmailProps) {
  return (
    <BusinessEmailLayout
      {...brand}
      eyebrow={
        customerName
          ? `Quote ${estimateNumber} for ${customerName}`
          : `Quote ${estimateNumber}`
      }
      amount={total}
      subline={expirationDate ? `Valid until ${expirationDate}` : undefined}
      button={{ label: viewEstimateButtonLabel, url: viewEstimateButtonUrl }}
      facts={[
        { label: 'Quote', value: estimateNumber },
        estimateDate && { label: 'Date', value: estimateDate },
        customerName && { label: 'Prepared for', value: customerName },
        { label: 'From', value: brand.companyName || '' },
      ]}
      message={message}
      items={documentLineItems(items)}
      totals={documentTotals({ subtotal, discount, adjustment, taxes, total })}
    />
  );
}

export const renderEstimateEmailTemplate = (props: EstimatePaymentEmailProps) =>
  renderEmail(<EstimatePaymentEmail {...props} />);
