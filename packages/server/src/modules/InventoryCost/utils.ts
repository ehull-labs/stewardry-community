import { chain, omit } from 'lodash';
import { ItemEntry } from '../TransactionItemEntry/models/ItemEntry';
import {
  IInventoryTransactionRecord,
  TInventoryTransactionDirection,
} from './types/InventoryCost.types';

/**
 * Grpups by transaction type and id the inventory transactions.
 * @param {IInventoryTransaction} invTransactions
 * @returns
 */
export function groupInventoryTransactionsByTypeId(
  transactions: { transactionType: string; transactionId: number }[],
): { transactionType: string; transactionId: number }[][] {
  return chain(transactions)
    .groupBy((t) => `${t.transactionType}-${t.transactionId}`)
    .values()
    .value();
}

/**
 * The stock document whose items entries become inventory transactions.
 */
export interface IInventoryTransactionsFromItemsEntries {
  transactionId: number;
  transactionType: string;
  transactionNumber?: string;

  exchangeRate?: number;

  warehouseId?: number | null;

  date: Date | string;
  direction: TInventoryTransactionDirection;
  entries: Array<ItemEntry | Partial<ItemEntry>>;
  createdAt: Date | string;
}

/**
 * Retrieves the unit cost of the given items entry in the base currency: the
 * line's net amount after its discount and excluding VAT, the same amount the
 * GL posts, divided by the quantity.
 * @param {ItemEntry | Partial<ItemEntry>} entry - Items entry.
 * @param {number} exchangeRate - Document exchange rate.
 * @returns {number}
 */
export function getItemEntryUnitCost(
  entry: ItemEntry | Partial<ItemEntry>,
  exchangeRate: number,
): number {
  // The model's getters (discount, VAT) need an instance, and a line saved
  // straight from its DTO may have no discount or VAT rate yet.
  // Relations are left out: only the line's own columns price it.
  const itemEntry = ItemEntry.fromJson({
    ...omit(entry, ['item', 'allocatedCostEntries']),
    discount: entry.discount ?? 0,
    taxRate: entry.taxRate ?? 0,
  });

  if (!itemEntry.quantity) return 0;

  // The rate column is unsigned, so a line discounted below zero costs 0.
  return Math.max(
    (itemEntry.totalExcludingTax / itemEntry.quantity) * exchangeRate,
    0,
  );
}

/**
 * Transforms the items entries to inventory transactions.
 * @param {IInventoryTransactionsFromItemsEntries} transaction
 * @returns {IInventoryTransactionRecord[]}
 */
export function transformItemEntriesToInventory(
  transaction: IInventoryTransactionsFromItemsEntries,
): IInventoryTransactionRecord[] {
  const exchangeRate = transaction.exchangeRate || 1;

  return transaction.entries.map((entry) => ({
    itemId: entry.itemId,
    quantity: entry.quantity,
    rate: getItemEntryUnitCost(entry, exchangeRate),
    transactionType: transaction.transactionType,
    transactionId: transaction.transactionId,
    direction: transaction.direction,
    date: transaction.date,
    entryId: entry.id,
    createdAt: transaction.createdAt,
    costAccountId: entry.costAccountId,

    warehouseId: entry.warehouseId || transaction.warehouseId,
    meta: {
      transactionNumber: transaction.transactionNumber,
      description: entry.description,
    },
  }));
}
