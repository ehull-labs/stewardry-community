import { Model } from 'objection';
import { BaseModel } from '@/models/Model';

export class ExpenseCategory extends BaseModel {
  public amount!: number;
  public allocatedCostAmount!: number;
  public expenseAccountId!: number;
  public projectId!: number;
  public description!: string;

  // VAT on the line, if any: the rate it was charged at and the tax worked
  // out from it when the expense was saved. Whether `amount` includes that tax
  // is the expense's `isInclusiveTax`.
  public taxRateId?: number | null;
  public taxRate?: number | null;
  public taxAmount!: number;

  // Simplified expense (flat-rate mileage) lines record what they were
  // worked out from: the kind of allowance, the units and the rate per unit.
  public allowanceType?: string | null;
  public quantity?: number | null;
  public unitRate?: number | null;

  /**
   * Table name
   */
  static get tableName() {
    return 'expense_transaction_categories';
  }

  /**
   * Virtual attributes.
   */
  static get virtualAttributes() {
    return ['unallocatedCostAmount'];
  }

  /**
   * Remain unallocated landed cost.
   * @return {number}
   */
  get unallocatedCostAmount() {
    return Math.max(this.amount - this.allocatedCostAmount, 0);
  }

  /**
   * Relationship mapping.
   */
  static get relationMappings() {
    const { Account } = require('../../Accounts/models/Account.model');

    return {
      expenseAccount: {
        relation: Model.BelongsToOneRelation,
        modelClass: Account,
        join: {
          from: 'expense_transaction_categories.expenseAccountId',
          to: 'accounts.id',
        },
      },
    };
  }
}
