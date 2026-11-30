import { Inject, Injectable } from '@nestjs/common';
import { keyBy, omit, sumBy } from 'lodash';
import { ItemEntry } from '@/modules/TransactionItemEntry/models/ItemEntry';
import { TaxRateModel } from './models/TaxRate.model';
import { TenantModelProxy } from '../System/models/TenantBaseModel';
import { ServiceError } from '../Items/ServiceError';
import { ERRORS } from './constants';
import {
  getDocumentDiscountRatio,
  getEntryTaxAfterDocumentDiscount,
} from '@/modules/TransactionItemEntry/document-discount';

@Injectable()
export class ItemEntriesTaxTransactions {
  constructor(
    @Inject(ItemEntry.name)
    private itemEntryModel: TenantModelProxy<typeof ItemEntry>,

    @Inject(TaxRateModel.name)
    private taxRateModel: TenantModelProxy<typeof TaxRateModel>,
  ) {}

  /**
   * Resolves the tax of a document's entries, from a tax code or a tax rate id,
   * into a rate on each line. A line without a tax rate is stored with none,
   * so an edit that takes the tax rate off an existing line clears it.
   *
   * Refuses an unknown tax code or tax rate here: an error thrown from an event
   * subscriber doesn't reach the request.
   * @param {any[]} entries
   * @returns {Promise<any[]>}
   */
  public assocTaxToEntries = async (entries: any[]) => {
    const withCode: any[] = await this.assocTaxRateIdFromCodeToEntries(entries);
    const withRate: any[] = await this.assocTaxRateFromTaxIdToEntries(withCode);

    if (withRate.some((entry) => entry.taxCode && !entry.taxRateId)) {
      throw new ServiceError(ERRORS.ITEM_ENTRY_TAX_RATE_CODE_NOT_FOUND);
    }
    if (withRate.some((e) => e.taxRateId && e.taxRate === undefined)) {
      throw new ServiceError(ERRORS.ITEM_ENTRY_TAX_RATE_ID_NOT_FOUND);
    }
    // The code has been resolved into a rate: it isn't stored on the line.
    return withRate.map((withCode: any) => ({
      ...omit(withCode, ['taxCode']),
      taxRateId: withCode.taxRateId || null,
      taxRate: withCode.taxRate ?? null,
    }));
  };

  /**
   * Associates tax amount withheld to the model.
   * @param model
   * @returns
   */
  public assocTaxAmountWithheldFromEntries = (model: any) => {
    const entries = model.entries.map((entry) =>
      this.itemEntryModel().fromJson(entry),
    );
    // A line without a tax rate has no tax amount: it mustn't void the others.
    // The document discount lowers every line's VAT by its share.
    const subtotal = sumBy(entries, (entry) => entry.netAmount);
    const ratio = getDocumentDiscountRatio(model, subtotal);

    model.taxAmountWithheld = sumBy(entries, (entry) =>
      getEntryTaxAfterDocumentDiscount(entry, ratio),
    );

    return model;
  };

  /**
   * Associates tax rate id from tax code to entries.
   * @param {any} entries
   */
  public assocTaxRateIdFromCodeToEntries = async (entries: any) => {
    const entriesWithCode = entries.filter((entry) => entry.taxCode);
    const taxCodes = entriesWithCode.map((entry) => entry.taxCode);
    const foundTaxCodes = await this.taxRateModel()
      .query()
      .whereIn('code', taxCodes);

    const taxCodesMap = keyBy(foundTaxCodes, 'code');

    return entries.map((entry) => {
      if (entry.taxCode) {
        entry.taxRateId = taxCodesMap[entry.taxCode]?.id;
      }
      return entry;
    });
  };

  /**
   * Associates tax rate from tax id to entries.
   * @returns {Promise<ItemEntry[]>}
   */
  public assocTaxRateFromTaxIdToEntries = async (entries: ItemEntry[]) => {
    const entriesWithId = entries.filter((e) => e.taxRateId);
    const taxRateIds = entriesWithId.map((e) => e.taxRateId);
    const foundTaxes = await this.taxRateModel()
      .query()
      .whereIn('id', taxRateIds);

    const taxRatesMap = keyBy(foundTaxes, 'id');

    return entries.map((entry) => {
      if (entry.taxRateId) {
        entry.taxRate = taxRatesMap[entry.taxRateId]?.rate;
      }
      return entry;
    });
  };
}
