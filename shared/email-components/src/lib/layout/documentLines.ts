import type { LineItem } from './SummaryBand';

/** True for a formatted amount worth showing (not empty, not zero). */
export const present = (value?: string) =>
  !!value && !/^[^\d-]*-?0+(?:[.,]0+)?[^\d]*$/.test(value.trim());

/** Document entries as panel lines: "Label × 2" with the line amount. */
export const documentLineItems = (
  items: Array<{ label: string; quantity?: string; rate?: string; total?: string }>,
): LineItem[] =>
  items.map((item) => ({
    label: item.label,
    detail: item.quantity ? `× ${item.quantity}` : undefined,
    amount: item.total ?? item.rate,
  }));
