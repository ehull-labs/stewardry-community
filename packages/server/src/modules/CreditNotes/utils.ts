import { CreditNotePdfTemplateAttributes } from './types/CreditNotes.types';
import { contactAddressTextFormat } from '@/utils/address-text-format';
import {
  lineDescription,
  lineName,
} from '@/modules/TransactionItemEntry/FreeTextLine';

export const transformCreditNoteToPdfTemplate = (
  // The transformed credit note, as GetCreditNoteService returns it.
  creditNote: any,
): Partial<CreditNotePdfTemplateAttributes> => {
  return {
    creditNoteDate: creditNote.formattedCreditNoteDate,
    creditNoteNumebr: creditNote.creditNoteNumber,

    total: creditNote.totalFormatted,
    subtotal: creditNote.formattedSubtotal,
    tax: creditNote.taxAmountWithheld
      ? creditNote.taxAmountWithheldFormatted
      : '',

    lines: creditNote.entries?.map((entry) => ({
      item: lineName(entry),
      description: lineDescription(entry),
      rate: entry.rateFormatted,
      quantity: entry.quantityFormatted,
      total: entry.totalFormatted,
    })),
    customerNote: creditNote.note,
    termsConditions: creditNote.termsConditions,
    customerAddress: contactAddressTextFormat(creditNote.customer),
  };
};
