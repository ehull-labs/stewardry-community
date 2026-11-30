/*
 * What an item puts on an entries line when it is chosen: its price,
 * description and tax rate, for a sale or a purchase, and on a sale its
 * income account.
 */

/** Whether the line sells the item or buys it. */
export type ItemRowType = 'SELLABLE' | 'PURCHASABLE';

interface ItemDetails {
  type?: string;
  sellPrice?: number | null;
  costPrice?: number | null;
  sellDescription?: string | null;
  purchaseDescription?: string | null;
  sellTaxRateId?: number | null;
  purchaseTaxRateId?: number | null;
  sellAccountId?: number | null;
}

interface ItemRowOptions {
  itemType: ItemRowType | string;
  /** A bill line, which can carry landed cost. */
  landedCost?: boolean;
  /** Whether the line shows a tax rate: false when not VAT registered. */
  enableTaxRates?: boolean;
}

/**
 * Landed cost applies to a service or non-inventory item only.
 * @param {ItemDetails} item - Any item shape; only its type is read.
 * @returns {boolean}
 */
export const isLandedCostDisabled = (item: unknown): boolean =>
  ['service', 'non-inventory'].indexOf(
    (item as ItemDetails | null | undefined)?.type ?? '',
  ) === -1;

/**
 * The line details the chosen item sets, merged over what the line had.
 * @param {ItemDetails} item
 * @param {ItemRowOptions} options
 * @returns {Record<string, unknown>}
 */
export function itemRowDetails(
  item: ItemDetails,
  { itemType, landedCost = false, enableTaxRates = true }: ItemRowOptions,
): Record<string, unknown> {
  const purchasable = itemType === 'PURCHASABLE';
  const taxRateId = purchasable ? item.purchaseTaxRateId : item.sellTaxRateId;

  return {
    rate: purchasable ? item.costPrice : item.sellPrice,
    description: purchasable ? item.purchaseDescription : item.sellDescription,
    quantity: 1,
    // A sale line shows the item's income account in its account column.
    ...(purchasable ? {} : { sellAccountId: item.sellAccountId ?? '' }),
    ...(landedCost
      ? { landedCost: false, landedCostDisabled: isLandedCostDisabled(item) }
      : {}),
    // A business that is not VAT registered sees no tax rate column, so the
    // line's tax rate is cleared: neither this item's default nor the one an
    // earlier item left behind may stay on the line unseen.
    taxRateId: enableTaxRates ? taxRateId : null,
  };
}
