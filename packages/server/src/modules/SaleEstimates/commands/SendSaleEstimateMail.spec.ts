import { SendSaleEstimateMail } from './SendSaleEstimateMail';
import { GetSaleEstimateMailTemplateService } from '../queries/GetSaleEstimateMailTemplate.service';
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
const estimate = {
  id: 7,
  estimateNumber: 'QU-0007',
  customer: { displayName: 'Brook Café Ltd' },
  formattedEstimateDate: '17 Nov 2026',
  formattedExpirationDate: '17 Dec 2026',
  formattedAmount: '£1,200.00',
  formattedSubtotal: '£1,000.00',
  discountAmountFormatted: '£0.00',
  adjustmentFormatted: '£0.00',
  totalFormatted: '£1,200.00',
  entries: [
    {
      item: { name: 'New kitchen radiators' },
      quantity: 2,
      rateFormatted: '£500.00',
      totalFormatted: '£1,000.00',
    },
  ],
};

/** Seam 1: the quote email as the transporter receives it. */
describe('SendSaleEstimateMail', () => {
  const send = async ({
    logo = businessEmailLogo('png'),
    logoUrl = 'https://s3/logo.png' as string | null,
    subject = 'Quote {Quote Number} from {Company Name}',
  } = {}) => {
    const { transporter, sent } = fakeMailTransporter();
    const getEstimate = { getEstimate: async () => estimate };
    const command = new SendSaleEstimateMail(
      { getSaleEstimatePdf: async () => [PDF, 'Quote-QU-0007'] } as any,
      getEstimate as any,
      contactMailNotification(),
      new GetSaleEstimateMailTemplateService(
        getEstimate as any,
        transformer(),
        {
          getPdfTemplate: async () => ({
            companyLogoUri: logoUrl,
            attributes: { primaryColor: '#0F6E66' },
          }),
        } as any,
        logo,
      ),
      quietEvents(),
      transporter,
      {} as any,
      businessEmailSender(),
      (() => ({})) as any,
      {} as any,
    );
    jest.spyOn(command, 'getMailOptions').mockResolvedValue({
      to: ['client@example.com'],
      from: ['info@stewardry.co.uk'],
      subject,
      message: 'Hi {Customer Name},\n\nHere is the quote we discussed.',
      attachEstimate: true,
    } as any);
    await command.sendMail(7, {} as any);
    return sent[0];
  };

  it('is sent as the business via Stewardry, with replies to the sender', async () => {
    const mail = await send();

    expect(mail.subject).toBe('Quote QU-0007 from Acme Plumbing Ltd');
    expectBusinessAddressing(mail);
  });

  it('still fills in a subject written with the old estimate names', async () => {
    const mail = await send({
      subject: 'Estimate {Estimate Number} for {Estimate Amount}',
    });

    expect(mail.subject).toBe('Estimate QU-0007 for £1,200.00');
  });

  it('leads with the quote amount and when it expires', async () => {
    const text = flat((await send()).text);

    expect(text).toContain(
      'Quote QU-0007 for Brook Café Ltd £1,200.00 Valid until 17 Dec 2026',
    );
    expect(text).toContain('Quote QU-0007 Date 17 Nov 2026');
    expect(text).toContain(
      'Prepared for Brook Café Ltd From Acme Plumbing Ltd',
    );
    expect(text).toContain('Hi Brook Café Ltd,');
    expect(text).toContain('New kitchen radiators × 2 £1,000.00');
    expect(text).toContain('Total £1,200.00');
  });

  it('embeds the logo and keeps the PDF', async () => {
    const mail = await send();

    expectBusinessEmailBody(mail, { brandColor: '#0F6E66', withLogo: true });
    expect(mail.attachments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ filename: 'Quote-QU-0007.pdf' }),
      ]),
    );
  });

  it('falls back to the wordmark when the logo cannot be fetched', async () => {
    const mail = await send({ logo: businessEmailLogo('fails') });

    expectBusinessEmailBody(mail, { brandColor: '#0F6E66', withLogo: false });
  });
});
