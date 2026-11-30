import { Transformer } from '../Transformer/Transformer';
import { Account } from './models/Account.model';
import { flatToNestedArray } from '@/utils/flat-to-nested-array';
import { assocDepthLevelToObjectTree } from '@/utils/assoc-depth-level-to-object-tree';
import { nestedArrayToFlatten } from '@/utils/nested-array-to-flatten';
import { IAccountsStructureType } from './Accounts.types';
import { TaxCategory } from '../SelfAssessment/TaxCategories';
import { DEFAULT_BUSINESS_USE_PERCENT } from '../SelfAssessment/BusinessUseSplit';
import { usesSelfAssessment } from '@/modules/Organization/BusinessType';

export class AccountTransformer extends Transformer {
  /**
   * Include these attributes to sale invoice object.
   * @returns {Array}
   */
  public includeAttributes = (): string[] => {
    return [
      'accountTypeLabel',
      'accountNormalFormatted',
      'formattedAmount',
      'flattenName',
      'bankBalanceFormatted',
      'lastFeedsUpdatedAtFormatted',
      'isFeedsPaused',
      'taxCategory',
      'disallowable',
      'businessUsePercent',
    ];
  };

  /**
   * Exclude attributes.
   * @returns {string[]}
   */
  public excludeAttributes = (): string[] => {
    return ['plaidItem'];
  };

  /**
   * Retrieves the flatten name with all dependants accounts names.
   * @param {IAccount} account -
   * @returns {string}
   */
  public flattenName = (account: Account): string => {
    const parentDependantsIds = this.options.accountsGraph.dependantsOf(
      account.id,
    );
    const prefixAccounts = parentDependantsIds.map((dependId) => {
      const node = this.options.accountsGraph.getNodeData(dependId);
      return `${node.name}: `;
    });
    return `${prefixAccounts}${account.name}`;
  };

  /**
   * The tax category, only for organisations that use tax categories: one
   * left from before a change of business type is not shown.
   * @param {Account} account
   * @returns {TaxCategory | null}
   */
  protected taxCategory = (account: Account): TaxCategory | null => {
    if (!this.usesTaxCategories()) return null;
    return account.taxCategory ?? null;
  };

  /**
   * Whether the account's costs are all disallowable; always false for
   * organisations that do not use tax categories.
   * @param {Account} account
   * @returns {boolean}
   */
  protected disallowable = (account: Account): boolean => {
    if (!this.usesTaxCategories()) return false;
    return Boolean(account.disallowable);
  };

  /**
   * The business use percentage; always 100 for organisations that do not
   * use tax categories.
   * @param {Account} account
   * @returns {number}
   */
  protected businessUsePercent = (account: Account): number => {
    if (!this.usesTaxCategories()) return DEFAULT_BUSINESS_USE_PERCENT;
    const percent = account.businessUsePercent;
    return percent === null || percent === undefined
      ? DEFAULT_BUSINESS_USE_PERCENT
      : Number(percent);
  };

  /** Whether the organisation in context uses tax categories (or is unknown). */
  private usesTaxCategories = (): boolean => {
    const organization = this.context?.organization;
    return !organization || usesSelfAssessment(organization.businessType);
  };

  /**
   * Retrieve formatted account amount.
   * @param {IAccount} invoice
   * @returns {string}
   */
  protected formattedAmount = (account: Account): string => {
    return this.formatNumber(account.amount, {
      currencyCode: account.currencyCode,
    });
  };

  /**
   * Retrieves the formatted bank balance.
   * @param {Account} account
   * @returns {string}
   */
  protected bankBalanceFormatted = (account: Account): string => {
    return this.formatNumber(account.bankBalance, {
      currencyCode: account.currencyCode,
    });
  };

  /**
   * Retrieves the formatted last feeds update at.
   * @param {IAccount} account
   * @returns {string}
   */
  protected lastFeedsUpdatedAtFormatted = (account: Account): string => {
    return account.lastFeedsUpdatedAt
      ? this.formatDate(account.lastFeedsUpdatedAt)
      : '';
  };

  /**
   * Detarmines whether the bank account connection is paused.
   * @param account
   * @returns {boolean}
   */
  protected isFeedsPaused = (account: Account): boolean => {
    return account.plaidItem?.isPaused || false;
  };

  /**
   * Retrieves formatted account type label.
   * @returns {string}
   */
  protected accountTypeLabel = (account: Account): string => {
    return this.context.i18n.t(account.accountTypeLabel);
  };

  /**
   * Retrieves formatted account normal.
   * @returns {string}
   */
  protected accountNormalFormatted = (account: Account): string => {
    return this.context.i18n.t(account.accountNormalFormatted);
  };

  /**
   * Transformes the accounts collection to flat or nested array.
   * @param {IAccount[]}
   * @returns {IAccount[]}
   */
  protected postCollectionTransform = (accounts: Account[]) => {
    // Transfom the flatten to accounts tree.
    const transformed = flatToNestedArray(accounts, {
      id: 'id',
      parentId: 'parentAccountId',
    });
    // Associate `accountLevel` attr to indicate object depth.
    const transformed2 = assocDepthLevelToObjectTree(
      transformed,
      1,
      'accountLevel',
    );
    return this.options.structure === IAccountsStructureType.Flat
      ? nestedArrayToFlatten(transformed2)
      : transformed2;
  };
}
