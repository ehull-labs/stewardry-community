/*
 * Free-text lines (#117, GLOSSARY.md): a line on an invoice, quote, receipt
 * or credit note that names no item. It has a description, quantity, rate,
 * tax rate and income account, and no effect on stock.
 */

/** The organisation setting a free-text line's income account defaults to. */
export const DEFAULT_INCOME_ACCOUNT_SETTING = {
  group: 'sales',
  key: 'default_income_account',
};

interface LineLike {
  itemId?: number | null;
  item?: { name?: string | null } | null;
  description?: string | null;
}

/**
 * Whether the line names no item (a line loaded with its item names one).
 * @param {LineLike} entry
 * @returns {boolean}
 */
export const isFreeTextLine = (entry: LineLike): boolean =>
  !entry.itemId && !entry.item;

/**
 * What a line is called on documents, emails and exports: its item's name,
 * or a free-text line's description.
 * @param {LineLike} entry
 * @returns {string}
 */
export const lineName = (entry: LineLike): string =>
  (isFreeTextLine(entry) ? entry.description : entry.item?.name) ?? '';

/**
 * The description printed under a line's name. A free-text line's
 * description is already its name, so it is not printed twice.
 * @param {LineLike} entry
 * @returns {string}
 */
export const lineDescription = (entry: LineLike): string =>
  isFreeTextLine(entry) ? '' : (entry.description ?? '');
