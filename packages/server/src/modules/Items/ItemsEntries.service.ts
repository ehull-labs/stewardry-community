import { Knex } from 'knex';
import { sumBy, difference, map } from 'lodash';
import { Inject, Injectable } from '@nestjs/common';
import { Item } from './models/Item';
import { ItemEntry } from '../TransactionItemEntry/models/ItemEntry';
import { ServiceError } from './ServiceError';
import { TenantModelProxy } from '../System/models/TenantBaseModel';
import { entriesAmountDiff } from '@/utils/entries-amount-diff';
import { ItemEntryDto } from '../TransactionItemEntry/dto/ItemEntry.dto';
import { Account } from '../Accounts/models/Account.model';
import { ACCOUNT_ROOT_TYPE } from '@/constants/accounts';
import { SETTINGS_PROVIDER } from '../Settings/Settings.types';
import { SettingsStore } from '../Settings/SettingsStore';
import {
  DEFAULT_INCOME_ACCOUNT_SETTING,
  isFreeTextLine,
} from '../TransactionItemEntry/FreeTextLine';

const ERRORS = {
  ITEMS_NOT_FOUND: 'ITEMS_NOT_FOUND',
  ENTRIES_IDS_NOT_FOUND: 'ENTRIES_IDS_NOT_FOUND',
  NOT_PURCHASE_ABLE_ITEMS: 'NOT_PURCHASE_ABLE_ITEMS',
  NOT_SELL_ABLE_ITEMS: 'NOT_SELL_ABLE_ITEMS',
  FREE_TEXT_LINE_DESCRIPTION_REQUIRED: 'FREE_TEXT_LINE_DESCRIPTION_REQUIRED',
  ENTRY_INCOME_ACCOUNT_NOT_FOUND: 'ENTRY_INCOME_ACCOUNT_NOT_FOUND',
  ENTRY_INCOME_ACCOUNT_NOT_INCOME: 'ENTRY_INCOME_ACCOUNT_NOT_INCOME',
  DEFAULT_INCOME_ACCOUNT_NOT_SET: 'DEFAULT_INCOME_ACCOUNT_NOT_SET',
};

@Injectable()
export class ItemsEntriesService {
  /**
   * @param {TenantModelProxy<typeof Item>} itemModel - Item model.
   * @param {TenantModelProxy<typeof ItemEntry>} itemEntryModel - Item entry model.
   */
  constructor(
    @Inject(Item.name)
    private readonly itemModel: TenantModelProxy<typeof Item>,

    @Inject(ItemEntry.name)
    private readonly itemEntryModel: TenantModelProxy<typeof ItemEntry>,

    @Inject(Account.name)
    private readonly accountModel: TenantModelProxy<typeof Account>,

    @Inject(SETTINGS_PROVIDER)
    private readonly settingsStore: () => SettingsStore,
  ) {}

  /**
   * Retrieve the inventory items entries of the reference id and type.
   * @param {string} referenceType - Reference type.
   * @param {number} referenceId - Reference id.
   * @return {Promise<IItemEntry[]>}
   */
  public async getInventoryEntries(
    referenceType: string,
    referenceId: number,
  ): Promise<ItemEntry[]> {
    const itemsEntries = await this.itemEntryModel()
      .query()
      .where('reference_type', referenceType)
      .where('reference_id', referenceId);

    const inventoryItems = await this.itemModel()
      .query()
      .whereIn(
        'id',
        map(
          itemsEntries.filter((e) => e.itemId),
          'itemId',
        ),
      )
      .where('type', 'inventory');

    const inventoryItemsIds = map(inventoryItems, 'id');

    return itemsEntries.filter(
      (itemEntry) => inventoryItemsIds.indexOf(itemEntry.itemId) !== -1,
    );
  }

  /**
   * Filter the given entries to inventory entries.
   * @param {IItemEntry[]} entries - Items entries.
   * @param {Knex.Transaction} trx - Knex transaction.
   * @returns {Promise<IItemEntry[]>}
   */
  public async filterInventoryEntries(
    entries: ItemEntry[],
    trx?: Knex.Transaction,
  ): Promise<ItemEntry[]> {
    // A free-text line has no item, so it never touches stock.
    const entriesItemsIds = entries
      .filter((e) => e.itemId)
      .map((e) => e.itemId);

    const inventoryItems = await this.itemModel()
      .query(trx)
      .whereIn('id', entriesItemsIds)
      .where('type', 'inventory');

    return entries.filter((entry) =>
      inventoryItems.some((item) => item.id === entry.itemId),
    );
  }

  /**
   * Validates the entries items ids. A free-text line names no item and is
   * not checked; only a sales document's DTO lets one through.
   * @param {IItemEntryDTO[]} itemEntries - Items entries.
   * @returns {Promise<Item[]>}
   */
  public async validateItemsIdsExistance(
    itemEntries: Array<{ itemId?: number | null }>,
  ) {
    const itemsIds = itemEntries
      .filter((e) => !isFreeTextLine(e))
      .map((e) => e.itemId);

    const foundItems = await this.itemModel().query().whereIn('id', itemsIds);

    const foundItemsIds = foundItems.map((item: Item) => item.id);
    const notFoundItemsIds = difference(itemsIds, foundItemsIds);

    if (notFoundItemsIds.length > 0) {
      throw new ServiceError(ERRORS.ITEMS_NOT_FOUND);
    }
    return foundItems;
  }

  /**
   * Validates the entries ids existance on the storage.
   * @param {number} referenceId -
   * @param {string} referenceType -
   * @param {IItemEntryDTO[]} entries -
   */
  public async validateEntriesIdsExistance(
    referenceId: number,
    referenceType: string,
    billEntries: ItemEntryDto[],
  ) {
    const entriesIds = billEntries
      .filter((e: ItemEntry) => e.id)
      .map((e: ItemEntry) => e.id);

    const storedEntries = await this.itemEntryModel()
      .query()
      .whereIn('reference_id', [referenceId])
      .whereIn('reference_type', [referenceType]);

    const storedEntriesIds = storedEntries.map((entry) => entry.id);
    const notFoundEntriesIds = difference(entriesIds, storedEntriesIds);

    if (notFoundEntriesIds.length > 0) {
      throw new ServiceError(ERRORS.ENTRIES_IDS_NOT_FOUND);
    }
  }

  /**
   * Validate the entries items that not purchase-able.
   * @param {IItemEntryDTO[]} itemEntries -
   */
  public async validateNonPurchasableEntriesItems(itemEntries: ItemEntryDto[]) {
    const itemsIds = itemEntries
      .filter((e) => !isFreeTextLine(e))
      .map((e: ItemEntryDto) => e.itemId);
    const purchasbleItems = await this.itemModel()
      .query()
      .where('purchasable', true)
      .whereIn('id', itemsIds);

    const purchasbleItemsIds = purchasbleItems.map((item: Item) => item.id);
    const notPurchasableItems = difference(itemsIds, purchasbleItemsIds);

    if (notPurchasableItems.length > 0) {
      throw new ServiceError(ERRORS.NOT_PURCHASE_ABLE_ITEMS);
    }
  }

  /**
   * Validate the entries items that not sell-able.
   * @param {IItemEntryDTO[]} itemEntries -
   */
  public async validateNonSellableEntriesItems(itemEntries: ItemEntryDto[]) {
    const itemsIds = itemEntries
      .filter((e) => !isFreeTextLine(e))
      .map((e: ItemEntryDto) => e.itemId);

    const sellableItems = await this.itemModel()
      .query()
      .where('sellable', true)
      .whereIn('id', itemsIds);

    const sellableItemsIds = sellableItems.map((item: Item) => item.id);
    const nonSellableItems = difference(itemsIds, sellableItemsIds);

    if (nonSellableItems.length > 0) {
      throw new ServiceError(ERRORS.NOT_SELL_ABLE_ITEMS);
    }
  }

  /**
   * Changes items quantity from the given items entries the new and old onces.
   * @param {IItemEntry[]} entries - Items entries.
   * @param {IItemEntry[]} oldEntries - Old items entries.
   */
  public async changeItemsQuantity(
    entries: ItemEntry[],
    oldEntries?: ItemEntry[],
  ): Promise<void> {
    const opers = [];

    const diffEntries = entriesAmountDiff(
      entries.filter((e) => e.itemId),
      oldEntries?.filter((e) => e.itemId),
      'quantity',
      'itemId',
    );
    diffEntries.forEach((entry: { itemId: number; quantity: number }) => {
      const changeQuantityOper = this.itemModel()
        .query()
        .where({ id: entry.itemId, type: 'inventory' })
        .modify('quantityOnHand', entry.quantity);

      opers.push(changeQuantityOper);
    });
    await Promise.all(opers);
  }

  /**
   * Increment items quantity from the given items entries.
   * @param {IItemEntry[]} entries - Items entries.
   */
  public async incrementItemsEntries(entries: ItemEntry[]): Promise<void> {
    return this.changeItemsQuantity(entries);
  }

  /**
   * Decrement items quantity from the given items entries.
   * @param {IItemEntry[]} entries - Items entries.
   */
  public async decrementItemsQuantity(_entries: ItemEntry[]): Promise<void> {
    // return this.changeItemsQuantity(
    //   entries.map((entry) => ({
    //     ...entry,
    //     quantity: entry.quantity * -1,
    //   })),
    // );
  }

  /**
   * Validates a sales document's free-text lines and the income accounts its
   * lines name: a free-text line needs a description, and a line's account
   * must be an income account.
   * @param {ItemEntryDto[]} entries
   * @throws {ServiceError}
   */
  public async validateFreeTextEntries(
    entries: Array<{
      itemId?: number | null;
      description?: string | null;
      sellAccountId?: number | null;
    }>,
  ): Promise<void> {
    if (
      entries.some(
        (entry) => isFreeTextLine(entry) && !entry.description?.trim(),
      )
    ) {
      throw new ServiceError(ERRORS.FREE_TEXT_LINE_DESCRIPTION_REQUIRED);
    }
    const accountsIds = [
      ...new Set(entries.map((e) => e.sellAccountId).filter(Boolean)),
    ];
    if (accountsIds.length === 0) return;

    const accounts = await this.accountModel()
      .query()
      .whereIn('id', accountsIds);

    if (accounts.length !== accountsIds.length) {
      throw new ServiceError(ERRORS.ENTRY_INCOME_ACCOUNT_NOT_FOUND);
    }
    if (!accounts.every((a) => a.isParentType(ACCOUNT_ROOT_TYPE.INCOME))) {
      throw new ServiceError(ERRORS.ENTRY_INCOME_ACCOUNT_NOT_INCOME);
    }
  }

  /**
   * The organisation's default income account, which a free-text line is
   * booked to unless it names its own.
   * @returns {Promise<number>}
   * @throws {ServiceError} when it is not set.
   */
  public async getDefaultIncomeAccountId(): Promise<number> {
    const settings = await this.settingsStore();
    const accountId = Number(settings.get(DEFAULT_INCOME_ACCOUNT_SETTING));

    if (!accountId) {
      throw new ServiceError(ERRORS.DEFAULT_INCOME_ACCOUNT_NOT_SET);
    }
    return accountId;
  }

  /**
   * Gives each free-text line without an income account the default income
   * account. Lines with an item are returned as they are.
   */
  public assocFreeTextEntriesDefaultAccount = async <
    T extends { itemId?: number | null; sellAccountId?: number | null },
  >(
    entries: T[],
  ): Promise<T[]> => {
    const needsDefault = entries.some(
      (entry) => isFreeTextLine(entry) && !entry.sellAccountId,
    );
    if (!needsDefault) return entries;

    const defaultAccountId = await this.getDefaultIncomeAccountId();

    return entries.map((entry) =>
      isFreeTextLine(entry) && !entry.sellAccountId
        ? { ...entry, sellAccountId: defaultAccountId }
        : entry,
    );
  };

  /**
   * Sets the cost/sell accounts to the invoice entries. A free-text line has
   * no item: it gets the default income account and no cost account.
   */
  public setItemsEntriesDefaultAccounts = async (entries: ItemEntryDto[]) => {
    const entriesItemsIds = entries
      .filter((e) => !isFreeTextLine(e))
      .map((e) => e.itemId);
    const items = entriesItemsIds.length
      ? await this.itemModel().query().whereIn('id', entriesItemsIds)
      : [];

    const withItemAccounts = entries.map((entry) => {
      if (isFreeTextLine(entry)) {
        return { ...entry, itemId: null, costAccountId: null };
      }
      const item = items.find((i) => i.id === entry.itemId);

      if (!item) {
        throw new Error(`Item with id ${entry.itemId} not found`);
      }

      return {
        ...entry,
        sellAccountId: entry.sellAccountId || item.sellAccountId,
        ...(item.type === 'inventory' && {
          costAccountId: entry.costAccountId || item.costAccountId,
        }),
      };
    });
    return this.assocFreeTextEntriesDefaultAccount(withItemAccounts);
  };

  /**
   * Retrieve the total items entries.
   * @param {ItemEntry[]} entries - Items entries.
   * @returns {number}
   */
  public getTotalItemsEntries(entries: ItemEntryDto[]): number {
    return sumBy(entries, (e) => ItemEntry.calcAmount(e));
  }

  /**
   * Retrieve the non-zero tax items entries.
   * @param {ItemEntry[]} entries -
   * @returns {ItemEntry[]}
   */
  public getNonZeroEntries(entries: ItemEntry[]): ItemEntry[] {
    return entries.filter((e) => e.taxRate > 0);
  }
}
