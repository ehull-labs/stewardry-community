import { SendSaleInvoiceMail } from './SendSaleInvoiceMail';
import { SendSaleInvoiceMailCommon } from './SendInvoiceInvoiceMailCommon.service';
import { GetInvoicePaymentMail } from '../queries/GetInvoicePaymentMail.service';
import {
  businessEmailLogo,
  businessEmailSender,
  contactMailNotification,
  expectBusinessAddressing,
  expectBusinessEmailBody,
  fakeMailTransporter,
  flat,
  quietEvents,
  transformer,
} from '@/modules/MailNotification/business-mail.fixtures-spec';

const LOGO_URL = 'https://s3.example/logo.png?X-Amz-Expires=300';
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
  dueAmountFormatted: '£1,284.00',
  overdueDays: 0,
  taxes: [{ name: 'VAT', taxRate: 20, taxRateAmountFormatted: '£214.00' }],
  entries: [
    {
      item: { name: 'Annual boiler service' },
      quantity: 1,
      rateFormatted: '£180.00',
      totalFormatted: '£180.00',
    },
    {
      item: { name: 'Radiator replacement' },
      quantity: 2,
      rateFormatted: '£420.00',
      totalFormatted: '£840.00',
    },
  ],
};

/**
 * Seam 1: the invoice email as the transporter receives it, built through
 * the real send command, formatter, template service and attributes
 * transformer. Only the database, PDF, payment link and logo download are
 * faked.
 */
describe('SendSaleInvoiceMail', () => {
  const send = async ({
    logoUrl = LOGO_URL as string | null,
    logo = businessEmailLogo('png'),
    primaryColor = '#0F6E66' as string | null,
    address = undefined as Record<string, string> | null | undefined,
    replyToEmail = null as string | null,
    tradingName = null as string | null,
  } = {}) => {
    const business = {
      replyToEmail,
      tradingName,
      ...(address === undefined ? {} : { address }),
    };
    const { transporter, sent } = fakeMailTransporter();
    const getSaleInvoice = { getSaleInvoice: async () => invoice };
    const invoiceMail = new SendSaleInvoiceMailCommon(
      getSaleInvoice as any,
      contactMailNotification(business),
      new GetInvoicePaymentMail(
        getSaleInvoice as any,
        {
          getPdfTemplate: async () => ({
            companyLogoUri: logoUrl,
            attributes: { primaryColor },
          }),
        } as any,
        transformer(business),
        logo,
      ),
      {
        generatePaymentLink: async () => ({ link: 'https://pay.example/inv' }),
      } as any,
      {} as any,
    );
    jest.spyOn(invoiceMail, 'getInvoiceMailOptions').mockResolvedValue({
      to: ['client@example.com'],
      from: ['info@stewardry.co.uk'],
      subject: 'Invoice {Invoice Number} from {Company Name}',
      message: 'Hi {Customer Name},\n\nThanks for your business.',
      attachInvoice: true,
    } as any);
    const command = new SendSaleInvoiceMail(
      { getSaleInvoicePdf: async () => [PDF, 'INV-0042'] } as any,
      invoiceMail,
      quietEvents(),
      transporter,
      {} as any,
      businessEmailSender(business),
      {} as any,
    );
    await command.sendMail(1, {} as any);
    return { mail: sent[0], logo };
  };

  it('is sent as the business via Stewardry, with replies to the sender', async () => {
    const { mail } = await send();

    expect(mail.subject).toBe('Invoice INV-0042 from Acme Plumbing Ltd');
    expectBusinessAddressing(mail);
  });

  it('names the business "legal name trading as trading name" when it has a trading name', async () => {
    const { mail } = await send({ tradingName: 'Acme Heating' });
    const text = flat(mail.text);

    expect(mail.subject).toBe(
      'Invoice INV-0042 from Acme Plumbing Ltd trading as Acme Heating',
    );
    expect(text).toContain('From Acme Plumbing Ltd trading as Acme Heating');
  });

  it('sends replies to the organisation Reply-to email when one is set', async () => {
    const { mail } = await send({ replyToEmail: 'accounts@acme.example' });

    expect(mail.replyTo).toBe('accounts@acme.example');
  });

  it('uses petrol when white text would be unreadable on the brand colour', async () => {
    const { mail } = await send({ primaryColor: '#F5E663' });

    expect(mail.html).toMatch(/background-color:\s*#123B5C/i);
    expect(mail.html).not.toMatch(/#F5E663/i);
  });

  it('leads with the amount due and due date, and a pay button', async () => {
    const { mail } = await send();
    const text = flat(mail.text);

    expect(text).toContain(
      'Invoice INV-0042 for Brook Café Ltd £1,284.00 Due 1 Dec 2026',
    );
    expect(text).toContain('View and pay invoice https://pay.example/inv');
    expect(mail.html).toContain('href="https://pay.example/inv"');
  });

  it('lists the facts, message, line items and totals', async () => {
    const { mail } = await send();
    const text = flat(mail.text);

    expect(text).toContain('Invoice INV-0042 Issued 17 Nov 2026');
    expect(text).toContain('Billed to Brook Café Ltd From Acme Plumbing Ltd');
    expect(text).toContain('Hi Brook Café Ltd,');
    expect(text).toContain('Radiator replacement × 2 £840.00');
    expect(text).toContain('Subtotal £1,070.00');
    expect(text).toContain('VAT (20%) £214.00');
    expect(text).toContain('Total £1,284.00');
    expect(text).not.toContain('Discount');
  });

  it('embeds the logo so it never expires, and keeps the PDF', async () => {
    const { mail, logo } = await send();

    expect(logo.fetched).toEqual([LOGO_URL]);
    expectBusinessEmailBody(mail, { brandColor: '#0F6E66', withLogo: true });
    expect(mail.attachments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ filename: 'INV-0042.pdf', content: PDF }),
      ]),
    );
  });

  it('shows the business name as a wordmark when there is no logo', async () => {
    const { mail, logo } = await send({ logoUrl: null });

    expect(logo.fetched).toEqual([]);
    expectBusinessEmailBody(mail, { brandColor: '#0F6E66', withLogo: false });
  });

  it('still sends, with the wordmark, when the logo cannot be fetched', async () => {
    const { mail } = await send({ logo: businessEmailLogo('fails') });

    expectBusinessEmailBody(mail, { brandColor: '#0F6E66', withLogo: false });
  });

  it('uses Stewardry petrol when the business never chose a colour', async () => {
    const { mail } = await send({ primaryColor: null });

    expect(mail.html).toMatch(/background-color:\s*#123B5C/i);
    expect(mail.html).not.toContain('rgb(0, 82, 204)');
  });

  it('leaves the address out of the footer when none is set', async () => {
    const { mail } = await send({ address: null });

    expect(mail.text).not.toContain(' · ');
    expect(flat(mail.text)).toContain(
      'Reply to this email to reach Acme Plumbing Ltd',
    );
  });
});
