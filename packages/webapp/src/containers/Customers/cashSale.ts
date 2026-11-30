/**
 * The organisation's Cash sale customer is the one its receipts belong to
 * when the sale was to no one in particular. The server makes it the first
 * time a receipt is saved without a customer, and only receipts may use it.
 */

type MaybeCashSale = { isCashSale?: boolean | null };

/** Whether the customer is the organisation's Cash sale customer. */
export const isCashSaleCustomer = (customer?: MaybeCashSale | null) =>
  !!customer?.isCashSale;

/**
 * The customers an invoice, quote, credit note or payment may pick: all but
 * the Cash sale customer.
 */
export const withoutCashSaleCustomer = <T extends MaybeCashSale>(
  customers: T[],
): T[] => customers.filter((customer) => !isCashSaleCustomer(customer));

/**
 * The receipt's customer as the request sends it: none, when left blank, so
 * the server gives the receipt to the Cash sale customer.
 */
export const receiptCustomerIdToRequest = (
  customerId: string | number | null | undefined,
): number | null =>
  customerId === '' || customerId === null || customerId === undefined
    ? null
    : Number(customerId);
