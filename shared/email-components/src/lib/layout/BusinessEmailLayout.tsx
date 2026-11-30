import {
  BandBrand,
  BandHeadline,
  BusinessFooter,
  EmailButton,
  FactsGrid,
  LineItemsPanel,
  Paragraphs,
  SummaryBandLayout,
  type Fact,
  type LineItem,
  type TotalLine,
} from './SummaryBand';
import { DEFAULT_BRAND_COLOR } from './tokens';
import { present } from './documentLines';

export interface BusinessBrandProps {
  companyName?: string;
  /** Usually `cid:<content id>`; absent → the business name as a wordmark. */
  companyLogoUri?: string;
  /** One line, e.g. "12 High Street, Leeds, LS1 4AB"; omitted when unset. */
  companyAddress?: string;
  primaryColor?: string;
}

interface BusinessEmailLayoutProps extends BusinessBrandProps {
  preview: string;
  /** e.g. "Invoice INV-0042 for Brook Café Ltd". */
  eyebrow: string;
  /** The figure the email is about: amount due, quote total, amount paid. */
  amount: string;
  /** e.g. "Due 1 Dec 2026". */
  subline?: string;
  button?: { label: string; url?: string };
  facts: Array<Fact | false | '' | undefined | null>;
  message?: string;
  items: LineItem[];
  totals: TotalLine[];
}

/**
 * Every business email (invoice, quote, receipt, payment received, credit
 * note) is this shape: the business's band leading with the amount, an
 * optional button, the key facts, the message, then the lines and totals.
 */
export function BusinessEmailLayout({
  preview,
  companyName = '',
  companyLogoUri,
  companyAddress,
  primaryColor,
  eyebrow,
  amount,
  subline,
  button,
  facts,
  message,
  items,
  totals,
}: BusinessEmailLayoutProps) {
  const color = readableBrandColor(primaryColor);
  return (
    <SummaryBandLayout
      preview={preview}
      bandColor={color}
      band={
        <>
          <BandBrand name={companyName} logoSrc={companyLogoUri} />
          <BandHeadline
            eyebrow={eyebrow}
            headline={amount}
            subline={subline}
            size="figure"
          />
        </>
      }
      footer={
        <BusinessFooter businessName={companyName} address={companyAddress} />
      }
    >
      {button?.url && (
        <EmailButton href={button.url} color={color}>
          {button.label}
        </EmailButton>
      )}
      <FactsGrid facts={facts.filter((fact): fact is Fact => !!fact && !!fact.value)} />
      <Paragraphs text={message} />
      {(items.length > 0 || totals.length > 0) && (
        <LineItemsPanel items={items} totals={totals} />
      )}
    </SummaryBandLayout>
  );
}

/** Subtotal, any discount, adjustment and tax lines, then the total. */
export const documentTotals = ({
  subtotal,
  discount,
  adjustment,
  taxes = [],
  total,
  totalLabel = 'Total',
}: {
  subtotal?: string;
  discount?: string;
  adjustment?: string;
  taxes?: Array<{ label: string; amount: string }>;
  total: string;
  totalLabel?: string;
}): TotalLine[] => [
  ...(present(subtotal) ? [{ label: 'Subtotal', value: subtotal! }] : []),
  ...(present(discount) ? [{ label: 'Discount', value: discount! }] : []),
  ...(present(adjustment) ? [{ label: 'Adjustment', value: adjustment! }] : []),
  ...taxes.map((tax) => ({ label: tax.label, value: tax.amount })),
  { label: totalLabel, value: total, strong: true },
];

/**
 * The business colour, if white text stays readable on it (WCAG contrast of
 * at least 3:1, the large-text minimum, since band text and buttons are
 * large or bold); otherwise Stewardry petrol. A pale brand colour would leave
 * the amount and the button label unreadable.
 */
export function readableBrandColor(color?: string | null): string {
  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((color || '').trim())?.[1];
  if (!hex) return DEFAULT_BRAND_COLOR;
  const full = hex.length === 3 ? hex.replace(/./g, (c) => c + c) : hex;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const contrastWithWhite = 1.05 / (luminance + 0.05);
  return contrastWithWhite >= 3 ? `#${full}` : DEFAULT_BRAND_COLOR;
}
