import { Mail } from '../Mail/Mail';
import { MailTransporter } from '../Mail/MailTransporter.service';
import { BusinessEmailSender } from './BusinessEmailSender.service';

/**
 * Business emails go out from Stewardry's address in the business's name,
 * and replies reach the business (ADR 0001). Asserted on what the
 * transporter receives.
 */
describe('BusinessEmailSender', () => {
  const build = ({
    businessName = 'Acme Plumbing Ltd',
    userEmail = 'tom@acme.example',
    replyToEmail = null as string | null,
  } = {}) => {
    const sent: any[] = [];
    const transporter = new MailTransporter({
      sendMail: async (options) => sent.push(options),
    } as any);
    const tenancyContext = {
      getTenantMetadata: async () => ({ name: businessName, replyToEmail }),
      getSystemUser: async () => ({ email: userEmail }),
    };
    const config = {
      get: (key: string) =>
        key === 'mail.from'
          ? { name: 'Stewardry', address: 'info@stewardry.co.uk' }
          : undefined,
    };
    const sender = new BusinessEmailSender(
      tenancyContext as any,
      config as any,
    );
    const send = async () => {
      const mail = new Mail().setTo('client@example.com').setSubject('Hi');
      await transporter.send(await sender.address(mail));
      return sent[0];
    };
    return { send };
  };

  it('sends as "{Business} via Stewardry" from the Stewardry address', async () => {
    const mail = await build().send();

    expect(mail.from).toEqual({
      name: 'Acme Plumbing Ltd via Stewardry',
      address: 'info@stewardry.co.uk',
    });
  });

  it('sends replies to the user who sent the email', async () => {
    const mail = await build({ userEmail: 'tom@acme.example' }).send();

    expect(mail.replyTo).toBe('tom@acme.example');
  });

  it('sends replies to the organisation Reply-to email when one is set', async () => {
    const mail = await build({ replyToEmail: 'accounts@acme.example' }).send();

    expect(mail.replyTo).toBe('accounts@acme.example');
  });

  it('strips line breaks so a business name cannot add headers', async () => {
    const mail = await build({
      businessName: 'Evil Ltd\r\nBcc: victim@example.com',
    }).send();

    expect(mail.from.name).toBe(
      'Evil Ltd Bcc: victim@example.com via Stewardry',
    );
    expect(mail.from.name).not.toMatch(/[\r\n]/);
  });

  it('produces a single safe From header for names with quotes and commas', async () => {
    const { createTransport } = await import('nodemailer');
    const transport = createTransport({ streamTransport: true, buffer: true });
    const options = await build({ businessName: 'Smith, "Jones" & Co' }).send();
    const info: any = await transport.sendMail(options);
    const fromHeaders = info.message
      .toString()
      .split('\r\n')
      .filter((line) => /^From:/i.test(line));

    expect(fromHeaders).toHaveLength(1);
    expect(fromHeaders[0]).toContain('<info@stewardry.co.uk>');
    expect(fromHeaders[0]).toContain('via Stewardry');
  });

  it('falls back to plain Stewardry when the business has no name', async () => {
    const mail = await build({ businessName: '  ' }).send();

    expect(mail.from).toEqual({
      name: 'Stewardry',
      address: 'info@stewardry.co.uk',
    });
  });
});
