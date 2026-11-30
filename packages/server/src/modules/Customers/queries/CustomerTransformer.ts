import { ContactTransfromer } from '../../Contacts/Contact.transformer';

export class CustomerTransfromer extends ContactTransfromer {
  /**
   * Include these attributes to expense object.
   * @returns {Array}
   */
  public includeAttributes = (): string[] => {
    return [
      'formattedBalance',
      'formattedOpeningBalance',
      'formattedOpeningBalanceAt',
      'customerType',
      'formattedCustomerType',
      'isCashSale',
    ];
  };

  /**
   * Whether this is the Cash sale customer, as a boolean rather than the
   * stored true-or-null flag.
   * @returns {boolean}
   */
  protected isCashSale = (customer): boolean => {
    return !!customer.isCashSale;
  };

  /**
   * Retrieve customer type.
   * @returns {string}
   */
  protected customerType = (customer): string => {
    return customer.contactType;
  };

  /**
   * Retrieve the formatted customer type.
   * @param customer
   * @returns {string}
   */
  protected formattedCustomerType = (customer): string => {
    const keywords = {
      individual: 'customer.type.individual',
      business: 'customer.type.business',
    };
    return this.context.i18n.t(keywords[customer.contactType] || '');
  };
}
