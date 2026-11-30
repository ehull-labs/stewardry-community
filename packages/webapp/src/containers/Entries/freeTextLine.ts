/*
 * Free-text lines (#117): a line on an invoice, quote, receipt or credit note
 * that names no item. It has a description, quantity, rate, tax rate and
 * income account, and no effect on stock. Its account defaults to the
 * organisation's default income account when the line names none.
 */
import * as Yup from 'yup';
import { isBlank } from '@/utils';

interface FormLine {
  itemId?: string | number | null;
  description?: string | null;
  quantity?: string | number | null;
  sellAccountId?: string | number | null;
}

interface ReadonlyLine {
  itemId?: number | null;
  item?: { name?: string | null } | null;
  description?: string | null;
}

/**
 * Whether the line names no item (a line loaded with its item names one).
 * @param {FormLine} line
 * @returns {boolean}
 */
export const isFreeTextLine = (line: FormLine | ReadonlyLine): boolean =>
  !line.itemId && !(line as ReadonlyLine).item;

/**
 * Whether a form line is filled in enough to be saved: an item or a
 * description, and a quantity. Blank lines are left out of the request.
 * @param {FormLine} line
 * @returns {boolean}
 */
export const isFilledLine = (line: FormLine): boolean =>
  Boolean(
    (line.itemId || String(line.description ?? '').trim()) && line.quantity,
  );

/**
 * The item and income account of a form line as the API takes them: blank
 * is null, so a free-text line names no item and one with no account gets the
 * default income account.
 * @param {T} line
 * @returns {T}
 */
export const lineItemAndAccountToRequest = <T extends FormLine>(
  line: T,
): T => ({
  ...line,
  itemId: line.itemId || null,
  sellAccountId: line.sellAccountId || null,
});

/**
 * A line form's item rule: a line with a quantity and rate needs an item, or
 * a description to make it a free-text line.
 */
export const lineItemIdSchema = () =>
  Yup.number()
    .nullable()
    .when(['quantity', 'rate', 'description'], {
      is: (quantity, rate, description) =>
        !isBlank(quantity) && !isBlank(rate) && isBlank(description),
      then: Yup.number().required(),
    });

/**
 * What a saved line is called in the document views: its item's name, or a
 * free-text line's description.
 * @param {ReadonlyLine} line
 * @returns {string}
 */
export const lineName = (line: ReadonlyLine): string =>
  (isFreeTextLine(line) ? line.description : line.item?.name) ?? '';

/**
 * The description shown beside a saved line's name. A free-text line's
 * description is already its name, so it is not shown twice.
 * @param {ReadonlyLine} line
 * @returns {string}
 */
export const lineDescription = (line: ReadonlyLine): string =>
  isFreeTextLine(line) ? '' : (line.description ?? '');
