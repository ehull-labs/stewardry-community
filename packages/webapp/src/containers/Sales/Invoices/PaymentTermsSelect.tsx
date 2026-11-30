import intl from 'react-intl-universal';
import {
  CUSTOM_PAYMENT_TERMS,
  NO_PAYMENT_TERMS,
  paymentTermsDaysOptions,
} from './paymentTerms';
import { FSelect } from '@/components';

interface PaymentTermsOption {
  value: string;
  label: string;
}

/** "On receipt", "7 days", "1 day". */
export function paymentTermsLabel(days: number): string {
  if (days === 0) return intl.get('payment_terms.on_receipt');
  if (days === 1) return intl.get('payment_terms.one_day');
  return intl.get('payment_terms.days', { days });
}

interface PaymentTermsSelectProps {
  name: string;
  /** The field's current value, kept as an option when it is no preset. */
  value?: string;
  /** Offer Custom, for an invoice whose due date was set by hand. */
  custom?: boolean;
  /** Label of the no-terms option; without one, no-terms is not offered. */
  noTermsLabel?: string;
  fastField?: boolean;
}

/**
 * Picks payment terms: on receipt, 7, 14 or 30 days, and Custom or no terms
 * where the form allows them.
 */
export function PaymentTermsSelect({
  name,
  value,
  custom = false,
  noTermsLabel,
  fastField,
}: PaymentTermsSelectProps) {
  const items: PaymentTermsOption[] = [
    ...(noTermsLabel ? [{ value: NO_PAYMENT_TERMS, label: noTermsLabel }] : []),
    ...paymentTermsDaysOptions(value).map((days) => ({
      value: String(days),
      label: paymentTermsLabel(days),
    })),
    ...(custom
      ? [
          {
            value: CUSTOM_PAYMENT_TERMS,
            label: intl.get('payment_terms.custom'),
          },
        ]
      : []),
  ];
  return (
    <FSelect
      name={name}
      items={items}
      valueAccessor={'value'}
      textAccessor={'label'}
      placeholder={noTermsLabel}
      popoverProps={{ minimal: true }}
      filterable={false}
      fastField={fastField}
    />
  );
}
