import { Injectable } from '@nestjs/common';
import { isEmpty } from 'lodash';
import { Mail } from '@/modules/Mail/Mail';
import { MailTransporter } from '@/modules/Mail/MailTransporter.service';
import { BusinessEmailSender } from '@/modules/MailNotification/BusinessEmailSender.service';
import { parseMailOptions } from '@/modules/MailNotification/utils';
import { formatMessage } from '@/utils/format-message';
import { SaleInvoicePdf } from '../queries/SaleInvoicePdf.service';
import {
  DEFAULT_INVOICE_REMINDER_MAIL_CONTENT,
  DEFAULT_INVOICE_REMINDER_MAIL_SUBJECT,
} from '../constants';
import { SendSaleInvoiceMailCommon } from './SendInvoiceInvoiceMailCommon.service';

export interface InvoiceReminderMailOptions {
  /** The organisation's subject; blank is the default. */
  subject?: string | null;
  /** The organisation's message; blank is the default. */
  message?: string | null;
  /** Days overdue in the organisation's time zone, for {Overdue Days}. */
  overdueDays: number;
}

/**
 * An overdue reminder for an invoice (#119), built as the invoice email is:
 * the same placeholders and company name, the business email layout with the
 * amount due and the payment link button, and the invoice PDF attached. It
 * goes to the customer's primary address from Stewardry's own address, as
 * every business email does.
 */
@Injectable()
export class SendSaleInvoiceReminderMail {
  constructor(
    private readonly invoiceMail: SendSaleInvoiceMailCommon,
    private readonly invoicePdf: SaleInvoicePdf,
    private readonly businessEmailSender: BusinessEmailSender,
    private readonly mailTransporter: MailTransporter,
  ) {}

  /**
   * The reminder, ready to send, or null when the customer has no email
   * address to send it to.
   * @param {number} saleInvoiceId
   * @param {InvoiceReminderMailOptions} options
   * @returns {Promise<Mail | null>}
   */
  public async prepare(
    saleInvoiceId: number,
    options: InvoiceReminderMailOptions,
  ): Promise<Mail | null> {
    // {Overdue Days} is counted in the organisation's time zone, not the
    // server's, so it is filled in before the invoice's own placeholders.
    const overdue = { 'Overdue Days': options.overdueDays };
    const subject = formatMessage(
      options.subject?.trim() || DEFAULT_INVOICE_REMINDER_MAIL_SUBJECT,
      overdue,
    );
    const message = formatMessage(
      options.message?.trim() || DEFAULT_INVOICE_REMINDER_MAIL_CONTENT,
      overdue,
    );
    const defaults = await this.invoiceMail.getInvoiceMailOptions(
      saleInvoiceId,
      subject,
      message,
    );
    const mailOptions = parseMailOptions(defaults, {});
    if (isEmpty(mailOptions.to)) return null;

    const formatted = await this.invoiceMail.formatInvoiceMailOptions(
      saleInvoiceId,
      mailOptions,
    );
    const [pdf, filename] =
      await this.invoicePdf.getSaleInvoicePdf(saleInvoiceId);

    return new Mail()
      .setSubject(formatted.subject)
      .setTo(formatted.to)
      .setContent(formatted.message)
      .setText(formatted.text)
      .setAttachments([
        ...(formatted.inlineAttachments || []),
        { filename: `${filename}.pdf`, content: pdf },
      ]);
  }

  /**
   * Sends a prepared reminder.
   * @param {Mail} mail
   */
  public async send(mail: Mail): Promise<void> {
    await this.mailTransporter.send(
      await this.businessEmailSender.address(mail),
    );
  }
}
