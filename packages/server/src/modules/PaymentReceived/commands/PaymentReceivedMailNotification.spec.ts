import { SendPaymentReceiveMailNotification } from './PaymentReceivedMailNotification';
import { GetPaymentReceivedMailTemplate } from '../queries/GetPaymentReceivedMailTemplate.service';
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

const payment = {
  id: 9,
  paymentReceiveNumber: 'PAY-0009',
  customer: { displayName: 'Brook Café Ltd' },
  formattedPaymentDate: '20 Nov 2026',
  formattedAmount: '£1,284.00',
  entries: [
    { invoice: { invoiceNo: 'INV-0042' }, paymentAmountFormatted: '£1,284.00' },
  ],
};

/** Seam 1: the payment-received email as the transporter receives it. */
describe('SendPaymentReceiveMailNotification', () => {
  const send = async ({ logo = businessEmailLogo('png') } = {}) => {
    const { transporter, sent } = fakeMailTransporter();
    const getPayment = { getPaymentReceive: async () => payment };
    const command = new SendPaymentReceiveMailNotification(
      getPayment as any,
      contactMailNotification(),
      quietEvents(),
      transporter,
      {} as any,
      new GetPaymentReceivedMailTemplate(
        getPayment as any,
        {
          getPdfTemplate: async () => ({
            companyLogoUri: 'https://s3/logo.png',
            attributes: { primaryColor: '#0F6E66' },
          }),
        } as any,
        transformer(),
        logo,
      ),
      businessEmailSender(),
      {} as any,
      (() => ({})) as any,
    );
    jest.spyOn(command, 'getMailOptions').mockResolvedValue({
      to: ['client@example.com'],
      from: ['info@stewardry.co.uk'],
      subject: 'Payment received by {Company Name}',
      message: 'Hi {Customer Name},\n\nThanks, we have received your payment.',
    } as any);
    await command.sendMail(9, {} as any);
    return sent[0];
  };

  it('is sent as the business via Stewardry, with replies to the sender', async () => {
    const mail = await send();

    expect(mail.subject).toBe('Payment received by Acme Plumbing Ltd');
    expectBusinessAddressing(mail);
  });

  it('is rendered in the design, not sent as the bare message', async () => {
    const mail = await send();

    expect(mail.html).toMatch(/^<!DOCTYPE html/);
    expectBusinessEmailBody(mail, { brandColor: '#0F6E66', withLogo: true });
  });

  it('shows the amount paid, the reference and the invoices it settled', async () => {
    const text = flat((await send()).text);

    expect(text).toContain(
      'Payment received from Brook Café Ltd £1,284.00 Received 20 Nov 2026, thank you',
    );
    expect(text).toContain('Reference PAY-0009 Date 20 Nov 2026');
    expect(text).toContain('Paid by Brook Café Ltd Paid to Acme Plumbing Ltd');
    expect(text).toContain('Invoice INV-0042 £1,284.00');
    expect(text).toContain('Total paid £1,284.00');
  });
});
