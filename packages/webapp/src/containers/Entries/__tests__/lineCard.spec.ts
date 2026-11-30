import { describe, expect, it } from 'vitest';
import {
  cardLineIndexes,
  isBlankLine,
  lineCardSummary,
  lineCardTax,
  lineCardTitle,
  newLineIndex,
} from '../lineCard';

const blank = { itemId: '', description: '', quantity: '', rate: '' };
const items = [
  { id: 3, name: 'Boiler service' },
  { id: 4, name: 'Radiator valve' },
];
const taxRates = [
  { id: 1, name: 'Standard rate', code: 'VAT', rate: 20 },
  { id: 2, name: 'Zero rate', code: '', rate: 0 },
];

describe('isBlankLine', () => {
  it('treats a spare grid line as blank', () => {
    expect(isBlankLine(blank)).toBe(true);
    expect(isBlankLine({ ...blank, description: '   ', quantity: null })).toBe(
      true,
    );
  });

  it('treats a spare line whose rate a currency change set to 0 as blank', () => {
    expect(isBlankLine({ ...blank, rate: 0, amount: 0 })).toBe(true);
  });

  it.each([
    [{ ...blank, itemId: 3 }],
    [{ ...blank, description: 'Call-out' }],
    [{ ...blank, quantity: 1 }],
    [{ ...blank, rate: 15 }],
  ])('keeps a line with something on it %o', (line) => {
    expect(isBlankLine(line)).toBe(false);
  });
});

describe('cardLineIndexes', () => {
  it('lists the lines that get a card, skipping spare lines', () => {
    expect(
      cardLineIndexes([
        { ...blank, itemId: 3, quantity: 1 },
        blank,
        { ...blank, description: 'Call-out', quantity: 1 },
        blank,
      ]),
    ).toEqual([0, 2]);
  });
});

describe('newLineIndex', () => {
  it('writes a new line over the first spare line', () => {
    expect(newLineIndex([{ ...blank, itemId: 3 }, blank, blank])).toBe(1);
  });

  it('adds it after the last line when there is no spare line', () => {
    expect(newLineIndex([{ ...blank, itemId: 3 }])).toBe(1);
    expect(newLineIndex([])).toBe(0);
  });
});

describe('lineCardTitle', () => {
  it('names an item line after its item', () => {
    expect(
      lineCardTitle({ itemId: 3, description: 'Annual service' }, items),
    ).toBe('Boiler service');
  });

  it('names a free-text line by its description', () => {
    expect(
      lineCardTitle({ itemId: '', description: ' Call-out ' }, items),
    ).toBe('Call-out');
  });

  it('falls back to the description when the item is not listed', () => {
    expect(lineCardTitle({ itemId: 99, description: 'Old item' }, items)).toBe(
      'Old item',
    );
  });
});

describe('lineCardTax', () => {
  const line = { taxRateId: 1, taxAmount: 20 };

  it('shows the rate code, percentage and tax amount', () => {
    expect(lineCardTax(line, { taxRates, currencyCode: 'GBP' })).toBe(
      'VAT 20%: £20.00',
    );
  });

  it('uses the name when the rate has no code', () => {
    expect(
      lineCardTax(
        { taxRateId: 2, taxAmount: 0 },
        { taxRates, currencyCode: 'GBP' },
      ),
    ).toBe('Zero rate 0%: £0.00');
  });

  it('shows no tax without a tax rate, or where tax is not shown', () => {
    expect(lineCardTax({ taxRateId: '' }, { taxRates })).toBeNull();
    expect(lineCardTax({ taxRateId: 42 }, { taxRates })).toBeNull();
    expect(lineCardTax(line, { taxRates, showsTax: false })).toBeNull();
  });
});

describe('lineCardSummary', () => {
  it('summarises an item line', () => {
    expect(
      lineCardSummary(
        {
          itemId: 3,
          quantity: 2,
          rate: 50,
          discount: '',
          amount: 100,
          taxRateId: 1,
          taxAmount: 20,
        },
        { items, taxRates, currencyCode: 'GBP' },
      ),
    ).toEqual({
      title: 'Boiler service',
      isFreeText: false,
      quantityRate: '2 × £50.00',
      discount: 0,
      amount: '£100.00',
      tax: 'VAT 20%: £20.00',
    });
  });

  it('summarises a free-text line with a discount and no tax', () => {
    expect(
      lineCardSummary(
        {
          itemId: '',
          description: 'Call-out',
          quantity: '1.5',
          rate: '40',
          discount: 10,
          amount: 54,
        },
        { items, taxRates, currencyCode: 'GBP' },
      ),
    ).toEqual({
      title: 'Call-out',
      isFreeText: true,
      quantityRate: '1.5 × £40.00',
      discount: 10,
      amount: '£54.00',
      tax: null,
    });
  });

  it('shows nothing owed on a line not yet priced', () => {
    expect(
      lineCardSummary(
        { itemId: 4, quantity: '', rate: '', amount: '' },
        { items, currencyCode: 'GBP' },
      ).quantityRate,
    ).toBe('0 × £0.00');
  });
});
