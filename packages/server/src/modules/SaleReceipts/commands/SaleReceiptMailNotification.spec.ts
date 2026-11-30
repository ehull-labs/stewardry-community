import { SaleReceiptMailNotification } from './SaleReceiptMailNotification';
import { GetSaleReceiptMailTemplateService } from '../queries/GetSaleReceiptMailTemplate.service';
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

const PDF = Buffer.from('%PDF-1.4');
const receipt = {
  id: 3,
  receiptNumber: 'REC-0003',
  customer: { displayName: 'Brook Café Ltd' },
  date: '2026-11-17',
  formattedReceiptDate: '17 Nov 2026',
  subtotalFormatted: '£150.00',
  discountAmountFormatted: '£0.00',
  adjustmentFormatted: '£0.00',
  totalFormatted: '£180.00',
  entries: [
    {
      item: { name: 'Boiler service' },
      quantity: 1,
      rateFormatted: '£150.00',
      totalFormatted: '£150.00',
    },
  ],
};

/** Seam 1: the receipt email as the transporter receives it. */
describe('SaleReceiptMailNotification', () => {
  const send = async ({ logo = businessEmailLogo('png') } = {}) => {
    const { transporter, sent } = fakeMailTransporter();
    const getReceipt = { getSaleReceipt: async () => receipt };
    const command = new SaleReceiptMailNotification(
      getReceipt as any,
      { saleReceiptPdf: async () => [PDF, 'REC-0003'] } as any,
      contactMailNotification(),
      quietEvents(),
      transporter,
      {} as any,
      businessEmailSender(),
      new GetSaleReceiptMailTemplateService(
        getReceipt as any,
        transformer(),
        {
          getPdfTemplate: async () => ({
            companyLogoUri: 'https://s3/logo.png',
            attributes: { primaryColor: '#0F6E66' },
          }),
        } as any,
        logo,
      ),
      (() => ({})) as any,
      {} as any,
    );
    jest.spyOn(command, 'getMailOptions').mockResolvedValue({
      to: ['client@example.com'],
      from: ['info@stewardry.co.uk'],
      subject: 'Receipt {Receipt Number} from {Company Name}',
      message: 'Hi {Customer Name},\n\nThanks for your payment.',
      attachReceipt: true,
    } as any);
    await command.sendMail(3, {} as any);
    return sent[0];
  };

  it('is sent as the business via Stewardry, with replies to the sender', async () => {
    const mail = await send();

    expect(mail.subject).toBe('Receipt REC-0003 from Acme Plumbing Ltd');
    expectBusinessAddressing(mail);
  });

  it('shows the amount paid and the reference', async () => {
    const text = flat((await send()).text);

    expect(text).toContain(
      'Receipt REC-0003 for Brook Café Ltd £180.00 Paid 17 Nov 2026',
    );
    expect(text).toContain('Receipt REC-0003 Date 17 Nov 2026');
    expect(text).toContain('Paid by Brook Café Ltd From Acme Plumbing Ltd');
    expect(text).toContain('Boiler service × 1 £150.00');
    expect(text).toContain('Total paid £180.00');
  });

  it('embeds the logo and keeps the PDF', async () => {
    const mail = await send();

    expectBusinessEmailBody(mail, { brandColor: '#0F6E66', withLogo: true });
    expect(mail.attachments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ filename: 'REC-0003.pdf' }),
      ]),
    );
  });
});
