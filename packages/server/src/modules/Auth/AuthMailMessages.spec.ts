import { AuthenticationMailMesssages } from './AuthMailMessages.esrvice';
import { MailTransporter } from '../Mail/MailTransporter.service';

/**
 * Seam 1: what leaves the server. Each email is built through the code that
 * really sends it and the assertions read the options the transporter gets.
 */

/** Plain text wraps at 80 columns; compare with whitespace collapsed. */
const flat = (text: string) => text.replace(/\s+/g, ' ');

describe('AuthenticationMailMesssages', () => {
  let sent: any[];
  let service: AuthenticationMailMesssages;

  beforeAll(() => {
    (global as any).__static_dirname = '/static';
  });

  beforeEach(() => {
    sent = [];
    const transporter = { sendMail: async (options) => sent.push(options) };
    service = new AuthenticationMailMesssages(
      { get: () => 'https://app.example.com' } as any,
      new MailTransporter(transporter as any),
    );
  });

  describe('sign-up confirmation', () => {
    const send = async (email = 'jane@example.com') => {
      await service.sendSignupVerificationMail(email, 'Jane Smith', 'abc123');
      return sent[0];
    };

    it('encodes the email in the confirmation link', async () => {
      const mail = await send('name+tag@example.com');
      const href = mail.html.match(
        /href="(https:\/\/app\.example\.com\/auth\/email_confirmation[^"]+)"/,
      )[1];
      const verifyUrl = new URL(href.replace(/&amp;/g, '&'));

      expect(verifyUrl.searchParams.get('email')).toBe('name+tag@example.com');
      expect(verifyUrl.searchParams.get('token')).toBe('abc123');
    });

    it('is addressed and titled as a Stewardry account email', async () => {
      const mail = await send();

      expect(mail.to).toBe('jane@example.com');
      expect(mail.subject).toBe('Verify your email for Stewardry');
      expect(mail.replyTo).toBeUndefined();
    });

    it('has a plain-text part carrying the confirmation link', async () => {
      const mail = await send();

      expect(flat(mail.text)).toContain('Confirm email address');
      expect(flat(mail.text)).toContain(
        'https://app.example.com/auth/email_confirmation?token=abc123',
      );
    });

    it('shows the Stewardry logo on a petrol band, with the account footer', async () => {
      const mail = await send();

      expect(mail.html).toContain('cid:stewardry_logo');
      expect(mail.attachments).toEqual([
        expect.objectContaining({
          cid: 'stewardry_logo',
          path: expect.stringMatching(/stewardry-mail\.png$/),
        }),
      ]);
      expect(mail.html).toMatch(/background-color:\s*#123B5C/i);
      expect(mail.html).toContain('https://stewardry.co.uk/about#get-in-touch');
      expect(mail.html).toContain('Need help? Contact us');
      expect(flat(mail.text)).toContain(
        'Budd and Todd Ltd, trading as Stewardry',
      );
      expect(flat(mail.text)).toContain('Company number 13766118');
    });

    it('never mentions Bigcapital', async () => {
      const mail = await send();

      expect(mail.html).not.toMatch(/bigcapital/i);
      expect(mail.text).not.toMatch(/bigcapital/i);
    });
  });

  describe('password reset', () => {
    const send = async () => {
      await service.sendResetPasswordMail(
        {
          email: 'jane@example.com',
          firstName: 'Jane',
          lastName: 'Smith',
        } as any,
        'tok123',
      );
      return sent[0];
    };

    it('is addressed and titled as a Stewardry account email', async () => {
      const mail = await send();

      expect(mail.to).toBe('jane@example.com');
      expect(mail.subject).toBe('Reset your Stewardry password');
      expect(mail.replyTo).toBeUndefined();
    });

    it('carries the reset link in HTML and plain text', async () => {
      const mail = await send();
      const url = 'https://app.example.com/auth/reset_password/tok123';

      expect(mail.html).toContain(`href="${url}"`);
      expect(flat(mail.text)).toContain('Reset password');
      expect(flat(mail.text)).toContain(url);
      expect(flat(mail.text)).toContain(
        'Nothing changes unless you use the link',
      );
    });

    it('shows the Stewardry logo, with the account footer', async () => {
      const mail = await send();

      expect(mail.html).toContain('cid:stewardry_logo');
      expect(mail.attachments).toEqual([
        expect.objectContaining({ cid: 'stewardry_logo' }),
      ]);
      expect(flat(mail.text)).toContain('a password reset was requested');
      expect(mail.html).toContain('https://stewardry.co.uk/about#get-in-touch');
      expect(flat(mail.text)).toContain('Company number 13766118');
    });

    it('never mentions Bigcapital', async () => {
      const mail = await send();

      expect(mail.html).not.toMatch(/bigcapital/i);
      expect(mail.text).not.toMatch(/bigcapital/i);
    });
  });
});
