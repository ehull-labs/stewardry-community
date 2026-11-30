/*
 * Phone layout for sales document lines (#120): under 640px the lines of an
 * invoice, quote, receipt or credit note show as cards. These are the pure
 * parts: which lines get a card, what a card says, and where a new line goes.
 */
import { isFreeTextLine } from './freeTextLine';
import { formattedAmount, isBlank } from '@/utils';

export interface CardLine {
  itemId?: string | number | null;
  description?: string | null;
  quantity?: string | number | null;
  rate?: string | number | null;
  discount?: string | number | null;
  amount?: string | number | null;
  taxRateId?: string | number | null;
  taxAmount?: string | number | null;
}

interface NamedItem {
  id: string | number;
  name?: string | null;
}

interface CardTaxRate {
  id: string | number;
  name?: string | null;
  code?: string | null;
  rate?: string | number | null;
}

export interface LineCardContext {
  items?: NamedItem[];
  taxRates?: CardTaxRate[];
  currencyCode?: string;
  /** Whether the document shows tax rates (false for a quote, or no VAT). */
  showsTax?: boolean;
}

export interface LineCardSummary {
  /** The item's name, or a free-text line's description. */
  title: string;
  isFreeText: boolean;
  /** "2 × £50.00". */
  quantityRate: string;
  /** The line's discount percentage, 0 when it has none. */
  discount: number;
  amount: string;
  /** "VAT 20%: £20.00", or null when the line shows no tax. */
  tax: string | null;
}

/**
 * Whether a line is one of the grid's empty spare lines: no item, no
 * description, no quantity, and no rate other than 0 (changing the customer
 * converts every line's rate to the new exchange rate, so a spare line's
 * blank rate becomes 0). Spare lines get no card.
 * @param {CardLine} line
 * @returns {boolean}
 */
export const isBlankLine = (line: CardLine): boolean =>
  isBlank(line.itemId) &&
  String(line.description ?? '').trim() === '' &&
  isBlank(line.quantity) &&
  (isBlank(line.rate) || Number(line.rate) === 0);

/**
 * The indexes of the lines that get a card, in their order on the document.
 * @param {CardLine[]} lines
 * @returns {number[]}
 */
export const cardLineIndexes = (lines: CardLine[]): number[] =>
  lines.reduce<number[]>(
    (indexes, line, index) =>
      isBlankLine(line) ? indexes : [...indexes, index],
    [],
  );

/**
 * Where a new line from the phone editor is written: over the first spare
 * line, or after the last line when there is none.
 * @param {CardLine[]} lines
 * @returns {number}
 */
export const newLineIndex = (lines: CardLine[]): number => {
  const index = lines.findIndex(isBlankLine);
  return index === -1 ? lines.length : index;
};

const toNumber = (value: unknown): number => {
  const number = typeof value === 'number' ? value : parseFloat(String(value));
  return Number.isFinite(number) ? number : 0;
};

/**
 * The card's title: the item's name, or a free-text line's description.
 * An item line whose item is not in the list falls back to its description.
 * @param {CardLine} line
 * @param {NamedItem[]} items
 * @returns {string}
 */
export const lineCardTitle = (line: CardLine, items: NamedItem[] = []) => {
  const description = String(line.description ?? '').trim();
  if (isFreeTextLine(line)) {
    return description;
  }
  const item = items.find((i) => String(i.id) === String(line.itemId));
  return item?.name || description;
};

/**
 * The tax a card shows: the rate's code (or name) and percentage, and the
 * line's tax amount. Null when the line has no tax rate.
 * @param {CardLine} line
 * @param {LineCardContext} context
 * @returns {string | null}
 */
export const lineCardTax = (
  line: CardLine,
  { taxRates = [], currencyCode = '', showsTax = true }: LineCardContext,
): string | null => {
  if (!showsTax || isBlank(line.taxRateId)) {
    return null;
  }
  const taxRate = taxRates.find((t) => String(t.id) === String(line.taxRateId));
  if (!taxRate) {
    return null;
  }
  const label = `${taxRate.code || taxRate.name || ''} ${toNumber(taxRate.rate)}%`;
  return `${label.trim()}: ${formattedAmount(toNumber(line.taxAmount), currencyCode)}`;
};

/**
 * What a line's card says.
 * @param {CardLine} line
 * @param {LineCardContext} context
 * @returns {LineCardSummary}
 */
export const lineCardSummary = (
  line: CardLine,
  context: LineCardContext,
): LineCardSummary => {
  const { items = [], currencyCode = '' } = context;
  const quantity = toNumber(line.quantity);
  const discount = toNumber(line.discount);
  const rate = formattedAmount(toNumber(line.rate), currencyCode);

  return {
    title: lineCardTitle(line, items),
    isFreeText: isFreeTextLine(line),
    quantityRate: `${quantity} × ${rate}`,
    discount,
    amount: formattedAmount(toNumber(line.amount), currencyCode),
    tax: lineCardTax(line, context),
  };
};
