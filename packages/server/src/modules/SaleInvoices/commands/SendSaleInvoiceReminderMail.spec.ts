import { SendSaleInvoiceReminderMail } from './SendSaleInvoiceReminderMail';
import { SendSaleInvoiceMailCommon } from './SendInvoiceInvoiceMailCommon.service';
import { GetInvoicePaymentMail } from '../queries/GetInvoicePaymentMail.service';
import {
  businessEmailLogo,
  businessEmailSender,
  contactMailNotification,
  expectBusinessAddressing,
  fakeMailTransporter,
  flat,
  transformer,
} from '@/modules/MailNotification/business-mail.fixtures-spec';

const PDF = Buffer.from('%PDF-1.4');

const invoice = {
  id: 1,
  invoiceNo: 'INV-0042',
  customer: { displayName: 'Brook Café Ltd' },
  invoiceDateFormatted: '17 Nov 2026',
  dueDateFormatted: '1 Dec 2026',
  subtotalFormatted: '£1,070.00',
  discountAmountFormatted: '£0.00',
  adjustmentFormatted: '£0.00',
  totalFormatted: '£1,284.00',
  dueAmountFormatted: '£784.00',
  // The server's own count, which the organisation's local one replaces.
  overdueDays: 99,
  taxes: [],
  entries: [
    {
      item: { name: 'Annual boiler service' },
      quantity: 1,
      rateFormatted: '£180.00',
      totalFormatted: '£180.00',
    },
  ],
};

/**
 * The overdue reminder (#119) as the transporter receives it, built through
 * the real invoice mail formatter, template and attributes. Only the
 * database, PDF, payment link and logo download are faked.
 */
describe('SendSaleInvoiceReminderMail', () => {
  const remind = async ({
    to = ['client@example.com'],
    subject = null as string | null,
    message = null as string | null,
  } = {}) => {
    const { transporter, sent } = fakeMailTransporter();
    const getSaleInvoice = { getSaleInvoice: async () => invoice };
    const invoiceMail = new SendSaleInvoiceMailCommon(
      getSaleInvoice as any,
      contactMailNotification(),
      new GetInvoicePaymentMail(
        getSaleInvoice as any,
        {
          getPdfTemplate: async () => ({
            companyLogoUri: null,
            attributes: { primaryColor: '#0F6E66' },
          }),
        } as any,
        transformer(),
        businessEmailLogo(),
      ),
      {
        generatePaymentLink: async () => ({ link: 'https://pay.example/inv' }),
      } as any,
      {} as any,
    );
    jest.spyOn(invoiceMail, 'getInvoiceMailOptions').mockImplementation(
      async (_id, defaultSubject, defaultMessage) =>
        ({
          to,
          from: [],
          subject: defaultSubject,
          message: defaultMessage,
          attachInvoice: true,
        }) as any,
    );
    const pdf = jest.fn(async () => [PDF, 'INV-0042'] as [Buffer, string]);
    const command = new SendSaleInvoiceReminderMail(
      invoiceMail,
      { getSaleInvoicePdf: pdf } as any,
      businessEmailSender(),
      transporter,
    );
    const mail = await command.prepare(1, {
      subject,
      message,
      overdueDays: 10,
    });
    if (mail) await command.send(mail);
    return { mail: sent[0], prepared: mail, pdf };
  };

  it('fills the default subject and message, counting days overdue locally', async () => {
    const { mail } = await remind();
    const text = flat(mail.text);

    expect(mail.subject).toBe(
      'Reminder: invoice INV-0042 from Acme Plumbing Ltd is overdue',
    );
    expect(text).toContain('Dear Brook Café Ltd,');
    expect(text).toContain('invoice INV-0042 is now overdue by 10 days.');
    expect(text).toContain('Balance due: £784.00');
    expect(text).not.toContain('99 days');
  });

  it('uses the organisation’s own subject and message', async () => {
    const { mail } = await remind({
      subject: 'Still waiting on {Invoice Number}',
      message:
        'Hi {Customer Name}, {Invoice Due Amount} is {Overdue Days} days late.',
    });

    expect(mail.subject).toBe('Still waiting on INV-0042');
    expect(flat(mail.text)).toContain(
      'Hi Brook Café Ltd, £784.00 is 10 days late.',
    );
  });

  it('states the balance due and carries the payment link', async () => {
    const { mail } = await remind();
    const text = flat(mail.text);

    expect(text).toContain('£784.00 Due 1 Dec 2026');
    expect(text).toContain('Amount due £784.00');
    expect(text).toContain('View and pay invoice https://pay.example/inv');
    expect(mail.html).toContain('href="https://pay.example/inv"');
  });

  it('attaches the invoice PDF and is sent as the business via Stewardry', async () => {
    const { mail } = await remind();

    expectBusinessAddressing(mail);
    expect(mail.to).toEqual(['client@example.com']);
    expect(mail.attachments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ filename: 'INV-0042.pdf', content: PDF }),
      ]),
    );
  });

  it('builds nothing for a customer with no email address', async () => {
    const { mail, prepared, pdf } = await remind({ to: [] });

    expect(prepared).toBeNull();
    expect(mail).toBeUndefined();
    expect(pdf).not.toHaveBeenCalled();
  });
});
