import { describe, expect, it } from 'vitest';
import * as Yup from 'yup';
import {
  isFilledLine,
  isFreeTextLine,
  lineDescription,
  lineItemAndAccountToRequest,
  lineItemIdSchema,
  lineName,
} from '../freeTextLine';

describe('isFilledLine', () => {
  it('keeps a line with an item and a quantity', () => {
    expect(isFilledLine({ itemId: 3, quantity: 1 })).toBe(true);
  });

  it('keeps a free-text line: a description and a quantity', () => {
    expect(
      isFilledLine({ itemId: '', description: 'Call-out', quantity: 1 }),
    ).toBe(true);
  });

  it.each([
    [{ itemId: '', description: '', quantity: 1 }],
    [{ itemId: '', description: '   ', quantity: 1 }],
    [{ itemId: 3, quantity: '' }],
    [{ itemId: '', description: 'Call-out', quantity: '' }],
  ])('leaves out a blank line %o', (line) => {
    expect(isFilledLine(line)).toBe(false);
  });
});

describe('lineItemAndAccountToRequest', () => {
  it('sends a free-text line with no item, and no account for the default', () => {
    expect(
      lineItemAndAccountToRequest({
        itemId: '',
        sellAccountId: '',
        description: 'Call-out',
      }),
    ).toEqual({ itemId: null, sellAccountId: null, description: 'Call-out' });
  });

  it('sends the item and account a line names', () => {
    expect(
      lineItemAndAccountToRequest({ itemId: 3, sellAccountId: 410 }),
    ).toEqual({ itemId: 3, sellAccountId: 410 });
  });
});

describe('lineItemIdSchema', () => {
  const schema = Yup.object().shape({
    quantity: Yup.number().nullable(),
    rate: Yup.number().nullable(),
    description: Yup.string().nullable(),
    itemId: lineItemIdSchema(),
  });
  const valid = (line: object) => schema.isValidSync(line);

  it('takes a line with an item', () => {
    expect(valid({ quantity: 1, rate: 10, itemId: 3 })).toBe(true);
  });

  it('takes a free-text line with a description and no item', () => {
    expect(
      valid({ quantity: 1, rate: 10, itemId: null, description: 'Call-out' }),
    ).toBe(true);
  });

  it('wants an item or a description on a priced line', () => {
    expect(
      valid({ quantity: 1, rate: 10, itemId: null, description: '' }),
    ).toBe(false);
  });

  it('takes a blank line', () => {
    expect(valid({ quantity: null, rate: null, itemId: null })).toBe(true);
  });
});

describe('a saved line in the document views', () => {
  it("shows an item line's item name and its description", () => {
    const line = {
      itemId: 3,
      item: { name: 'Boiler service' },
      description: 'Annual',
    };

    expect(isFreeTextLine(line)).toBe(false);
    expect(lineName(line)).toBe('Boiler service');
    expect(lineDescription(line)).toBe('Annual');
  });

  it("shows a free-text line's description in place of the item name, once", () => {
    const line = { itemId: null, item: null, description: 'Call-out charge' };

    expect(isFreeTextLine(line)).toBe(true);
    expect(lineName(line)).toBe('Call-out charge');
    expect(lineDescription(line)).toBe('');
  });
});
