import { contactAddressTextFormat } from '@/utils/address-text-format';
import { EstimatePdfBrandingAttributes } from './constants';
import {
  lineDescription,
  lineName,
} from '@/modules/TransactionItemEntry/FreeTextLine';

export const transformEstimateToPdfTemplate = (
  estimate,
): Partial<EstimatePdfBrandingAttributes> => {
  return {
    expirationDate: estimate.formattedExpirationDate,
    estimateNumebr: estimate.estimateNumber,
    estimateDate: estimate.formattedEstimateDate,
    lines: estimate.entries.map((entry) => ({
      item: lineName(entry),
      description: lineDescription(entry),
      rate: entry.rateFormatted,
      quantity: entry.quantityFormatted,
      total: entry.totalFormatted,
    })),
    total: estimate.formattedSubtotal,
    subtotal: estimate.formattedSubtotal,
    customerNote: estimate.note,
    termsConditions: estimate.termsConditions,
    customerAddress: contactAddressTextFormat(estimate.customer),
  };
};

export const transformEstimateToMailDataArgs = (estimate: any) => {
  return {
    'Customer Name': estimate.customer.displayName,
    'Quote Number': estimate.estimateNumber,
    'Quote Date': estimate.formattedEstimateDate,
    'Quote Amount': estimate.formattedAmount,
    'Quote Expiration Date': estimate.formattedExpirationDate,
  };
};

/**
 * The placeholder names from before estimates became quotes, so a subject or
 * message written with them still fills in when it is sent. They are not
 * offered in the send drawer.
 * @param {any} estimate
 * @returns {Record<string, string>}
 */
export const transformEstimateToLegacyMailDataArgs = (estimate: any) => {
  return {
    'Estimate Number': estimate.estimateNumber,
    'Estimate Date': estimate.formattedEstimateDate,
    'Estimate Amount': estimate.formattedAmount,
    'Estimate Expiration Date': estimate.formattedExpirationDate,
  };
};
