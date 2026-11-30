// Test helpers for business email specs. The "-spec.ts" suffix keeps this
// file out of the build (tsconfig.build excludes *spec.ts) without Jest
// running it as a test (Jest only runs *.spec.ts).
import { MailTransporter } from '../Mail/MailTransporter.service';
import { BusinessEmailSender } from './BusinessEmailSender.service';
import { BusinessEmailLogo } from './BusinessEmailLogo.service';
import { ContactMailNotification } from './ContactMailNotification';
import { TransformerInjectable } from '../Transformer/TransformerInjectable.service';
import { TenantMetadata } from '../System/models/TenantMetadataModel';

/** A MailTransporter whose transport records what it was asked to send. */
export const fakeMailTransporter = () => {
  const sent: any[] = [];
  const transporter = new MailTransporter({
    sendMail: async (options) => sent.push(options),
  } as any);
  return { transporter, sent };
};

export interface FakeBusiness {
  businessName?: string;
  tradingName?: string | null;
  userEmail?: string;
  address?: Record<string, string> | null;
  replyToEmail?: string | null;
}

/** The tenancy context of a business, as the mail code reads it. */
export const fakeTenancy = ({
  businessName = 'Acme Plumbing Ltd',
  tradingName = null,
  userEmail = 'tom@acme.example',
  address = {
    address1: '12 High Street',
    city: 'Leeds',
    postalCode: 'LS1 4AB',
  },
  replyToEmail = null,
}: FakeBusiness = {}) => {
  // A real model, so its getters (the name documents print) work.
  const metadata = Object.assign(new TenantMetadata(), {
    name: businessName,
    tradingName,
    replyToEmail,
    address,
    baseCurrency: 'GBP',
    dateFormat: 'DD MMM YYYY',
  });
  return {
    getTenant: async () => ({ organizationId: 'org1', metadata }),
    getTenantMetadata: async () => metadata,
    getSystemUser: async () => ({ id: 1, email: userEmail }),
  } as any;
};

/** A real TransformerInjectable over the fake tenancy. */
export const transformer = (business: FakeBusiness = {}) =>
  new TransformerInjectable(fakeTenancy(business), {} as any);

/** A real ContactMailNotification over the fake tenancy. */
export const contactMailNotification = (business: FakeBusiness = {}) =>
  new ContactMailNotification({} as any, fakeTenancy(business), {} as any);

export const PNG_BYTES = Buffer.from('89504e470d0a1a0a0000', 'hex');

/**
 * A real BusinessEmailLogo whose download either returns a PNG, fails, or
 * is never asked for (no logo set).
 */
export const businessEmailLogo = (outcome: 'png' | 'fails' = 'png') => {
  const logo = new BusinessEmailLogo();
  const fetched: string[] = [];
  logo.fetchLogo = async (url: string) => {
    fetched.push(url);
    if (outcome === 'fails') return new Response('denied', { status: 403 });
    return new Response(PNG_BYTES, {
      status: 200,
      headers: { 'content-type': 'image/png' },
    });
  };
  return Object.assign(logo, { fetched });
};

/** A real BusinessEmailSender over a fake tenancy context and config. */
export const businessEmailSender = (business: FakeBusiness = {}) =>
  new BusinessEmailSender(fakeTenancy(business), {
    get: (key: string) =>
      key === 'mail.from'
        ? { name: 'Stewardry', address: 'info@stewardry.co.uk' }
        : undefined,
  } as any);

/** An event emitter that accepts and ignores every event. */
export const quietEvents = () => ({ emitAsync: async () => [] }) as any;

/** Formatted mail options as the send commands expect them. */
export const formattedOptions = (overrides = {}) => ({
  subject: 'Your document',
  to: ['client@example.com'],
  cc: [],
  bcc: [],
  from: ['info@stewardry.co.uk'],
  message: '<p>Hello</p>',
  ...overrides,
});

export const expectBusinessAddressing = (mail: any) => {
  expect(mail.from).toEqual({
    name: 'Acme Plumbing Ltd via Stewardry',
    address: 'info@stewardry.co.uk',
  });
  expect(mail.replyTo).toBe('tom@acme.example');
};

/** Plain text wraps at 80 columns; compare with whitespace collapsed. */
export const flat = (text: string) => text.replace(/\s+/g, ' ');

/** Business-email checks every send path shares. */
export const expectBusinessEmailBody = (
  mail: any,
  { brandColor, withLogo }: { brandColor: string; withLogo: boolean },
) => {
  expect(mail.html).toMatch(
    new RegExp(`background-color:\\s*${brandColor}`, 'i'),
  );
  if (withLogo) {
    expect(mail.html).toContain('src="cid:business_logo"');
    expect(mail.attachments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          cid: 'business_logo',
          content: PNG_BYTES,
          contentType: 'image/png',
        }),
      ]),
    );
  } else {
    expect(mail.html).not.toContain('cid:business_logo');
    expect(mail.html).toMatch(/Noto Serif[^>]*>Acme Plumbing Ltd</);
    expect(mail.attachments ?? []).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ cid: 'business_logo' }),
      ]),
    );
  }
  expect(mail.html).not.toContain('X-Amz-');
  expect(flat(mail.text)).toContain(
    'Acme Plumbing Ltd · 12 High Street, Leeds, LS1 4AB',
  );
  expect(flat(mail.text)).toContain(
    'Reply to this email to reach Acme Plumbing Ltd',
  );
  expect(flat(mail.text)).toContain('Sent with Stewardry');
  expect(mail.html).not.toMatch(/Powered by/i);
  expect(mail.html).not.toMatch(/bigcapital/i);
  expect(mail.text).not.toMatch(/bigcapital/i);
};
