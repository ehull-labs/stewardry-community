import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Knex } from 'knex';
import { Customer } from './models/Customer';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { ContactService } from '@/modules/Contacts/types/Contacts.types';
import { ServiceError } from '@/modules/Items/ServiceError';
import { events } from '@/common/events/events';
import { isDuplicateKeyError } from '@/utils/is-duplicate-key-error';
import { ICustomerEventCreatedPayload } from './types/Customers.types';
import { ERRORS } from './constants';

/** The name the Cash sale customer is made with; the business may rename it. */
export const CASH_SALE_CUSTOMER_NAME = 'Cash sale';

/**
 * Throws when the customer is the Cash sale customer, which only receipts may
 * use: an invoice, quote, credit note or payment is always to someone.
 * @param {object} customer - The document's customer.
 */
export const validateCustomerNotCashSale = (customer: object) => {
  // A Contact as well as a Customer: both read the same contacts row.
  if ((customer as Pick<Customer, 'isCashSale'>)?.isCashSale) {
    throw new ServiceError(
      ERRORS.CASH_SALE_CUSTOMER_RECEIPTS_ONLY,
      'The Cash sale customer can only be used on sale receipts.',
    );
  }
};

/**
 * The organisation's Cash sale customer: the one its receipts belong to when
 * the sale was to no one in particular. It is made the first time a receipt
 * is saved without a customer, and found by its flag, never by its name.
 */
@Injectable()
export class CashSaleCustomer {
  constructor(
    private readonly tenancyContext: TenancyContext,
    private readonly eventPublisher: EventEmitter2,

    @Inject(Customer.name)
    private readonly customerModel: TenantModelProxy<typeof Customer>,
  ) {}

  /**
   * Retrieves the Cash sale customer, or null when none has been made yet.
   * @param {Knex.Transaction} trx
   * @param {boolean} latest - Read past the transaction's snapshot, with a
   * share lock, so a customer another transaction just committed is seen.
   */
  public async find(
    trx?: Knex.Transaction,
    latest = false,
  ): Promise<Customer | undefined> {
    const query = this.customerModel().query(trx).findOne({ isCashSale: true });

    return latest ? await query.forShare() : await query;
  }

  /**
   * Retrieves the Cash sale customer, making it first when there is none.
   *
   * Two receipts saved at once without a customer may both find none and both
   * insert one. The unique index on the flag lets only one insert through; the
   * other waits for it to commit, fails, and reuses the customer it made.
   * @param {Knex.Transaction} trx - The receipt's transaction.
   * @returns {Promise<Customer>}
   */
  public async findOrCreate(trx: Knex.Transaction): Promise<Customer> {
    const existing = await this.find(trx);

    if (existing) {
      return existing;
    }
    const tenant = await this.tenancyContext.getTenant(true);
    let customer: Customer;

    try {
      customer = await this.customerModel().query(trx).insertAndFetch({
        contactService: ContactService.Customer,
        contactType: 'individual',
        displayName: CASH_SALE_CUSTOMER_NAME,
        currencyCode: tenant?.metadata?.baseCurrency,
        openingBalanceExchangeRate: 1,
        active: true,
        isCashSale: true,
      });
    } catch (error) {
      if (!isDuplicateKeyError(error)) {
        throw error;
      }
      const made = await this.find(trx, true);

      if (!made) {
        throw error;
      }
      return made;
    }
    // Triggers `onCustomerCreated` event, so the audit log records it.
    await this.eventPublisher.emitAsync(events.customers.onCreated, {
      customer,
      customerId: customer.id,
      trx,
    } as ICustomerEventCreatedPayload);

    return customer;
  }
}
