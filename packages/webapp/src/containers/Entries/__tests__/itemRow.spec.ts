import { describe, expect, it } from 'vitest';
import { itemRowDetails } from '../itemRow';
import { updateTableRow } from '@/utils';

const item = {
  type: 'service',
  sellPrice: 120,
  costPrice: 80,
  sellDescription: 'Boiler service',
  purchaseDescription: 'Boiler service (bought in)',
  sellTaxRateId: 3,
  purchaseTaxRateId: 4,
  sellAccountId: 401,
};

describe('itemRowDetails', () => {
  it("puts a sold item's price, description and tax rate on the line", () => {
    expect(
      itemRowDetails(item, { itemType: 'SELLABLE', enableTaxRates: true }),
    ).toEqual({
      rate: 120,
      description: 'Boiler service',
      quantity: 1,
      sellAccountId: 401,
      taxRateId: 3,
    });
  });

  it("gives a bought item's line no income account", () => {
    expect(
      itemRowDetails(item, { itemType: 'PURCHASABLE', enableTaxRates: true }),
    ).not.toHaveProperty('sellAccountId');
  });

  it("puts a bought item's cost and purchase tax rate on the line", () => {
    expect(
      itemRowDetails(item, { itemType: 'PURCHASABLE', enableTaxRates: true }),
    ).toMatchObject({ rate: 80, taxRateId: 4 });
  });

  it('clears the tax rate when a business that is not VAT registered changes the item', () => {
    const details = itemRowDetails(item, {
      itemType: 'SELLABLE',
      enableTaxRates: false,
    });
    expect(details.taxRateId).toBeNull();

    // The line had the earlier item's tax rate: it must not stay there unseen.
    const [line] = updateTableRow(0, details)([{ itemId: 1, taxRateId: 9 }]);
    expect(line.taxRateId).toBeNull();
  });

  it('offers landed cost on a bill line only for a service or non-inventory item', () => {
    expect(
      itemRowDetails(
        { ...item, type: 'inventory' },
        { itemType: 'PURCHASABLE', landedCost: true, enableTaxRates: true },
      ),
    ).toMatchObject({ landedCost: false, landedCostDisabled: true });
    expect(
      itemRowDetails(item, {
        itemType: 'PURCHASABLE',
        landedCost: true,
        enableTaxRates: true,
      }),
    ).toMatchObject({ landedCost: false, landedCostDisabled: false });
  });
});
