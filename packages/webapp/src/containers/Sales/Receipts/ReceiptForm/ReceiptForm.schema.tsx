import intl from 'react-intl-universal';
import * as Yup from 'yup';
import { DATATYPES_LENGTH } from '@/constants/dataTypes';
import { lineItemIdSchema } from '@/containers/Entries/freeTextLine';

const Schema = Yup.object().shape({
  // Blank is a cash sale: the server gives the receipt to the Cash sale customer.
  customerId: Yup.string().nullable().label(intl.get('customer_name_')),
  receiptDate: Yup.date().required().label(intl.get('receipt_date_')),
  receiptNumber: Yup.string()
    .nullable()
    .max(DATATYPES_LENGTH.STRING)
    .label(intl.get('receipt_no_')),
  depositAccountId: Yup.number().required().label(intl.get('deposit_account_')),
  referenceNo: Yup.string().min(1).max(DATATYPES_LENGTH.STRING),
  receiptMessage: Yup.string()
    .trim()
    .min(1)
    .max(DATATYPES_LENGTH.STRING)
    .label(intl.get('receipt_message_')),
  statement: Yup.string()
    .trim()
    .min(1)
    .max(DATATYPES_LENGTH.TEXT)
    .label(intl.get('note')),
  closed: Yup.boolean(),
  branchId: Yup.string(),
  warehouseId: Yup.string(),
  exchangeRate: Yup.number(),
  entries: Yup.array().of(
    Yup.object().shape({
      quantity: Yup.number()
        .nullable()
        .max(DATATYPES_LENGTH.INT_10)
        .when(['rate'], {
          is: (rate) => rate,
          then: Yup.number().required(),
        }),
      rate: Yup.number().nullable().max(DATATYPES_LENGTH.INT_10),
      // An item, or a description for a free-text line.
      itemId: lineItemIdSchema(),
      discount: Yup.number().nullable().min(0).max(DATATYPES_LENGTH.INT_10),
      description: Yup.string().nullable().max(DATATYPES_LENGTH.TEXT),
    }),
  ),
});

const CreateReceiptFormSchema = Schema;
const EditReceiptFormSchema = Schema;

export { CreateReceiptFormSchema, EditReceiptFormSchema };
