import { Inject, Injectable } from '@nestjs/common';
import { SETTINGS_PROVIDER } from '@/modules/Settings/Settings.types';
import { SettingsStore } from '@/modules/Settings/SettingsStore';
import { ServiceError } from '@/modules/Items/ServiceError';
import { Customer } from '@/modules/Customers/models/Customer';
import { SaleInvoice } from '../models/SaleInvoice';
import { ERRORS } from '../constants';
import {
  InvoiceTerms,
  PAYMENT_TERMS_SETTING,
  PaymentTermsDays,
  reconcileInvoiceTerms,
  resolveDefaultPaymentTerms,
  toPaymentTermsDays,
} from '../PaymentTerms';

interface InvoiceTermsDTO {
  invoiceDate: Date | string;
  dueDate?: Date | string | null;
  paymentTermsDays?: number | null;
}

/**
 * Works out the payment terms an invoice is saved with, and the due date
 * they give it.
 */
@Injectable()
export class SaleInvoicePaymentTerms {
  constructor(
    @Inject(SETTINGS_PROVIDER)
    private readonly settingsStore: () => SettingsStore,
  ) {}

  /** The organisation's default terms, from invoice settings. */
  public async organisationDefault(): Promise<PaymentTermsDays> {
    const store = await this.settingsStore();
    return toPaymentTermsDays(store.get(PAYMENT_TERMS_SETTING));
  }

  /**
   * Terms sent with the invoice win, null (Custom) included. Left out, a new
   * invoice takes the customer's terms, then the organisation's; an edited
   * one keeps its own, and its due date if none was sent either.
   */
  public async invoiceTerms(
    customer: Customer,
    dto: InvoiceTermsDTO,
    oldSaleInvoice?: SaleInvoice,
  ): Promise<InvoiceTerms> {
    let paymentTermsDays: PaymentTermsDays;

    if (dto.paymentTermsDays !== undefined) {
      paymentTermsDays = toPaymentTermsDays(dto.paymentTermsDays);
    } else if (oldSaleInvoice) {
      paymentTermsDays = toPaymentTermsDays(oldSaleInvoice.paymentTermsDays);
    } else {
      paymentTermsDays = resolveDefaultPaymentTerms(
        customer.paymentTermsDays,
        await this.organisationDefault(),
      );
    }
    const dueDate =
      dto.dueDate ??
      (paymentTermsDays === null ? oldSaleInvoice?.dueDate : null);

    const terms = reconcileInvoiceTerms({
      invoiceDate: dto.invoiceDate,
      dueDate,
      paymentTermsDays,
    });
    if (!terms.dueDate) {
      throw new ServiceError(ERRORS.SALE_INVOICE_DUE_DATE_REQUIRED);
    }
    return terms;
  }
}
