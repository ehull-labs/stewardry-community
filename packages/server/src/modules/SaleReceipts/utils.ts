import { ISaleReceiptBrandingTemplateAttributes } from './types/SaleReceipts.types';
import { contactAddressTextFormat } from '@/utils/address-text-format';
import {
  lineDescription,
  lineName,
} from '@/modules/TransactionItemEntry/FreeTextLine';

export const transformReceiptToBrandingTemplateAttributes = (
  // The transformed receipt, as GetSaleReceipt returns it.
  saleReceipt: any,
): Partial<ISaleReceiptBrandingTemplateAttributes> => {
  return {
    total: saleReceipt.totalFormatted,
    subtotal: saleReceipt.subtotalFormatted,
    tax: saleReceipt.taxAmountWithheld
      ? saleReceipt.taxAmountWithheldFormatted
      : '',
    lines: saleReceipt.entries?.map((entry) => ({
      item: lineName(entry),
      description: lineDescription(entry),
      rate: entry.rateFormatted,
      quantity: entry.quantityFormatted,
      total: entry.totalFormatted,
    })),
    // The template's prop is spelt receiptNumebr.
    receiptNumebr: saleReceipt.receiptNumber,
    receiptDate: saleReceipt.formattedReceiptDate,
    adjustment: saleReceipt.adjustmentFormatted,
    discount: saleReceipt.discountAmountFormatted,
    discountLabel: saleReceipt.discountPercentageFormatted
      ? `Discount [${saleReceipt.discountPercentageFormatted}]`
      : 'Discount',
    customerAddress: contactAddressTextFormat(saleReceipt.customer),
  };
};

export const transformReceiptToMailDataArgs = (saleReceipt: any) => {
  return {
    'Customer Name': saleReceipt.customer.displayName,
    'Receipt Number': saleReceipt.receiptNumber,
    'Receipt Date': saleReceipt.formattedReceiptDate,
    'Receipt Amount': saleReceipt.formattedAmount,
  };
};
