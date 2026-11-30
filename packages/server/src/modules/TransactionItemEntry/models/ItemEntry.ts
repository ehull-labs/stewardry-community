import { DiscountType } from '@/common/types/Discount';
import { BaseModel } from '@/models/Model';
import { BillLandedCostEntry } from '@/modules/BillLandedCosts/models/BillLandedCostEntry';
import { Item } from '@/modules/Items/models/Item';
import {
  getExlusiveTaxAmount,
  getInclusiveTaxAmount,
} from '@/modules/TaxRates/utils';
import { Model } from 'objection';

export class ItemEntry extends BaseModel {
  public referenceType: string;
  public referenceId: string;

  public index: number;
  public itemId: number;
  public description: string;

  public sellAccountId: number;
  public costAccountId: number;

  public quantity: number;
  public rate: number;

  public taxRate: number;
  public isInclusiveTax: number;

  public landedCost: boolean;
  public allocatedCostAmount: number;

  public discountType: DiscountType;
  public discount: number;

  public adjustment: number;

  public taxRateId: number;

  public warehouseId: number;

  item: Item;
  allocatedCostEntries: BillLandedCostEntry[];

  /**
   * Table name.
   * @returns {string}
   */
  static get tableName() {
    return 'items_entries';
  }

  /**
   * Timestamps columns.
   * @returns {string[]}
   */
  get timestamps() {
    return ['createdAt', 'updatedAt'];
  }

  /**
   * Virtual attributes.
   * @returns {string[]}
   */
  static get virtualAttributes() {
    return [
      // Amount (qty * rate)
      'amount',

      // Amount after the line discount (qty * rate - discount)
      'netAmount',

      'taxAmount',

      // Subtotal (qty * rate) + (tax inclusive)
      'subtotalInclusingTax',

      // Subtotal Tax Exclusive (Subtotal - Tax Amount)
      'subtotalExcludingTax',

      // Subtotal (qty * rate) + (tax inclusive)
      'subtotal',

      // Discount (Is percentage ? amount * discount : discount)
      'discountAmount',

      // Total (Subtotal - Discount)
      'total',
    ];
  }

  /**
   * Item entry total: the line after its discount, with tax.
   * @returns {number}
   */
  get total() {
    return this.isInclusiveTax
      ? this.netAmount
      : this.netAmount + this.taxAmount;
  }

  /**
   * Total (excluding tax): the line after its discount, without tax.
   * @returns {number}
   */
  get totalExcludingTax() {
    return this.isInclusiveTax
      ? this.netAmount - this.taxAmount
      : this.netAmount;
  }

  /**
   * The line amount after its line discount, as entered: including tax when
   * the document's prices include tax.
   * @returns {number}
   */
  get netAmount() {
    return this.amount - this.discountAmount;
  }

  /**
   * Item entry amount.
   * Amount of item entry that may include or exclude tax.
   * @returns {number}
   */
  get amount() {
    return this.quantity * this.rate;
  }

  /**
   * Subtotal amount (tax inclusive).
   * @returns {number}
   */
  get subtotal() {
    return this.subtotalInclusingTax;
  }

  /**
   * Item entry amount including tax, before the line discount.
   * @returns {number}
   */
  get subtotalInclusingTax() {
    return this.isInclusiveTax
      ? this.amount
      : this.amount + this.taxOn(this.amount);
  }

  /**
   * Subtotal amount (tax exclusive), before the line discount.
   * @returns {number}
   */
  get subtotalExcludingTax() {
    return this.isInclusiveTax
      ? this.amount - this.taxOn(this.amount)
      : this.amount;
  }

  /**
   * Line discount amount: a percentage of the line amount, or a fixed amount.
   * A line with no discount type is a percentage, the column's default.
   * @returns {number}
   */
  get discountAmount() {
    return ItemEntry.calcDiscountAmount(this);
  }

  /**
   * Tag rate fraction.
   * @returns {number}
   */
  get tagRateFraction() {
    return this.taxRate / 100;
  }

  /**
   * Tax amount withheld: VAT is due on what is actually charged, so on the
   * line after its discount.
   * @returns {number}
   */
  get taxAmount() {
    return this.taxOn(this.netAmount);
  }

  /**
   * Tax on the given amount of this line, as entered.
   * @param {number} amount
   * @returns {number}
   */
  private taxOn(amount: number): number {
    return this.isInclusiveTax
      ? getInclusiveTaxAmount(amount, this.taxRate)
      : getExlusiveTaxAmount(amount, this.taxRate);
  }

  /**
   * Remain unallocated landed cost.
   * @return {number}
   */
  get unallocatedCostAmount() {
    return Math.max(this.amount - this.allocatedCostAmount, 0);
  }

  /**
   * Line discount of the given entry (a model or a DTO).
   * @returns {number}
   */
  static calcDiscountAmount(itemEntry: {
    quantity?: number;
    rate?: number;
    discount?: number | null;
    discountType?: DiscountType | string | null;
  }): number {
    const amount = (itemEntry.quantity || 0) * (itemEntry.rate || 0);
    const discount = itemEntry.discount || 0;

    return itemEntry.discountType === DiscountType.Amount
      ? discount
      : amount * (discount / 100);
  }

  /**
   * Line amount after its line discount, of the given entry (a model or a DTO).
   * @returns {number}
   */
  static calcAmount(itemEntry: {
    quantity?: number;
    rate?: number;
    discount?: number | null;
    discountType?: DiscountType | string | null;
  }): number {
    const amount = (itemEntry.quantity || 0) * (itemEntry.rate || 0);
    return amount - ItemEntry.calcDiscountAmount(itemEntry);
  }

  /**
   * Item entry relations.
   */
  static get relationMappings() {
    // Required lazily: these models import ItemEntry themselves.
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { Item } = require('../../Items/models/Item');
    const { SaleInvoice } = require('../../SaleInvoices/models/SaleInvoice');
    const {
      BillLandedCostEntry,
    } = require('../../BillLandedCosts/models/BillLandedCostEntry');
    const { Bill } = require('../../Bills/models/Bill');
    const { SaleReceipt } = require('../../SaleReceipts/models/SaleReceipt');
    const { SaleEstimate } = require('../../SaleEstimates/models/SaleEstimate');
    const { TaxRateModel } = require('../../TaxRates/models/TaxRate.model');
    // const { Expense } = require('../../Expenses/models/Expense.model');
    // const ProjectTask = require('models/Task');
    /* eslint-enable @typescript-eslint/no-require-imports */

    return {
      item: {
        relation: Model.BelongsToOneRelation,
        modelClass: Item,
        join: {
          from: 'items_entries.itemId',
          to: 'items.id',
        },
      },
      allocatedCostEntries: {
        relation: Model.HasManyRelation,
        modelClass: BillLandedCostEntry,
        join: {
          from: 'items_entries.referenceId',
          to: 'bill_located_cost_entries.entryId',
        },
      },

      invoice: {
        relation: Model.BelongsToOneRelation,
        modelClass: SaleInvoice,
        join: {
          from: 'items_entries.referenceId',
          to: 'sales_invoices.id',
        },
      },

      bill: {
        relation: Model.BelongsToOneRelation,
        modelClass: Bill,
        join: {
          from: 'items_entries.referenceId',
          to: 'bills.id',
        },
      },

      estimate: {
        relation: Model.BelongsToOneRelation,
        modelClass: SaleEstimate,
        join: {
          from: 'items_entries.referenceId',
          to: 'sales_estimates.id',
        },
      },

      /**
       * Sale receipt reference.
       */
      receipt: {
        relation: Model.BelongsToOneRelation,
        modelClass: SaleReceipt,
        join: {
          from: 'items_entries.referenceId',
          to: 'sales_receipts.id',
        },
      },

      /**
       * Project task reference.
       */
      // projectTaskRef: {
      //   relation: Model.HasManyRelation,
      //   modelClass: ProjectTask.default,
      //   join: {
      //     from: 'items_entries.projectRefId',
      //     to: 'tasks.id',
      //   },
      // },

      /**
       * Project expense reference.
       */
      // projectExpenseRef: {
      //   relation: Model.HasManyRelation,
      //   modelClass: Expense.default,
      //   join: {
      //     from: 'items_entries.projectRefId',
      //     to: 'expenses_transactions.id',
      //   },
      // },

      /**
       * Project bill reference.
       */
      // projectBillRef: {
      //   relation: Model.HasManyRelation,
      //   modelClass: Bill,
      //   join: {
      //     from: 'items_entries.projectRefId',
      //     to: 'bills.id',
      //   },
      // },

      /**
       * Tax rate reference.
       */
      tax: {
        relation: Model.HasOneRelation,
        modelClass: TaxRateModel,
        join: {
          from: 'items_entries.taxRateId',
          to: 'tax_rates.id',
        },
      },
    };
  }
}
