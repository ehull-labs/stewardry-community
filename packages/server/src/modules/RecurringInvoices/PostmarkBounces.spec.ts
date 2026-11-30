import {
  PostmarkBounces,
  bounceReason,
  isAuthorised,
  isHardBounce,
  readPostmarkEvent,
} from './PostmarkBounces.service';
import {
  RecordRecurringInvoiceBounceJob,
  postmarkMetadataHeaders,
} from './constants';

const basic = (user: string, password: string) =>
  `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;

const hardBounce = {
  ID: 4323372036,
  RecordType: 'Bounce',
  Type: 'HardBounce',
  Inactive: true,
  Email: 'accounts@acme.example',
  Description:
    'The server was unable to deliver your message (ex: unknown user, mailbox not found).',
  Metadata: { 'stewardry-org': 'org-a', 'stewardry-invoice': '42' },
};

describe('Postmark bounce helpers', () => {
  it('accepts only the configured password', () => {
    expect(isAuthorised(basic('postmark', 's3cret'), 's3cret')).toBe(true);
    expect(isAuthorised(basic('postmark', 'wrong!'), 's3cret')).toBe(false);
    expect(isAuthorised(basic('postmark', 's3cret'), undefined)).toBe(false);
    expect(isAuthorised(undefined, 's3cret')).toBe(false);
    expect(isAuthorised('Bearer s3cret', 's3cret')).toBe(false);
  });

  it('treats hard bounces and deactivated addresses as failures, not soft ones', () => {
    expect(isHardBounce(hardBounce)).toBe(true);
    expect(
      isHardBounce({ RecordType: 'Bounce', Type: 'BadEmailAddress' }),
    ).toBe(true);
    expect(
      isHardBounce({ RecordType: 'Bounce', Type: 'Blocked', Inactive: true }),
    ).toBe(true);
    expect(isHardBounce({ RecordType: 'Bounce', Type: 'SoftBounce' })).toBe(
      false,
    );
    expect(isHardBounce({ RecordType: 'Bounce', Type: 'Transient' })).toBe(
      false,
    );
    expect(isHardBounce({ RecordType: 'SpamComplaint' })).toBe(false);
  });

  it('says where the email went and why it bounced', () => {
    expect(bounceReason(hardBounce)).toBe(
      'The invoice email to accounts@acme.example bounced: The server was unable to deliver your message (ex: unknown user, mailbox not found).',
    );
    expect(bounceReason({})).toBe('The invoice email bounced.');
  });

  it('reads a body as Postmark sends it or with its keys camel-cased', () => {
    const camelCased = {
      id: 4323372036,
      recordType: 'Bounce',
      type: 'HardBounce',
      inactive: true,
      email: 'accounts@acme.example',
      description: hardBounce.Description,
      metadata: { stewardryOrg: 'org-a', stewardryInvoice: '42' },
    };
    expect(readPostmarkEvent(camelCased)).toEqual(
      readPostmarkEvent(hardBounce),
    );
    expect(readPostmarkEvent(hardBounce)).toMatchObject({
      RecordType: 'Bounce',
      Metadata: { 'stewardry-org': 'org-a', 'stewardry-invoice': '42' },
    });
  });

  it('tags a recurring invoice email with its organisation and invoice', () => {
    expect(postmarkMetadataHeaders('org-a', 42)).toEqual({
      'X-PM-Metadata-stewardry-org': 'org-a',
      'X-PM-Metadata-stewardry-invoice': '42',
    });
  });
});

describe('PostmarkBounces.receive', () => {
  const setup = (token: string | undefined = 's3cret') => {
    const added: Array<{ name: string; data: any; opts: any }> = [];
    const queue = {
      add: jest.fn(async (name: string, data: any, opts: any) => {
        added.push({ name, data, opts });
      }),
    };
    const tenantModel = {
      query: () => ({
        findOne: async ({ organizationId }) =>
          organizationId === 'org-a' ? { id: 7, organizationId } : undefined,
      }),
    };
    const ownerQuery: any = {
      where: () => ownerQuery,
      first: async () => ({ tenantId: 7, userId: 3, role: 'owner' }),
    };
    const userTenantModel = { query: () => ownerQuery };
    const service = new PostmarkBounces(
      { get: () => token } as any,
      queue as any,
      tenantModel as any,
      userTenantModel as any,
    );
    return { service, added };
  };

  it('queues a hard bounce on a recurring invoice to be recorded in its organisation', async () => {
    const { service, added } = setup();
    await expect(
      service.receive(basic('postmark', 's3cret'), hardBounce),
    ).resolves.toBe('queued');
    expect(added).toEqual([
      {
        name: RecordRecurringInvoiceBounceJob,
        data: {
          organizationId: 'org-a',
          userId: 3,
          saleInvoiceId: 42,
          reason: bounceReason(hardBounce),
        },
        opts: expect.objectContaining({
          jobId: 'bounce-org-a-42-4323372036',
        }),
      },
    ]);
  });

  it('refuses a request without the password, and everything when no token is set', async () => {
    await expect(
      setup().service.receive(basic('postmark', 'nope'), hardBounce),
    ).resolves.toBe('unauthorised');
    await expect(
      setup('').service.receive(basic('postmark', 's3cret'), hardBounce),
    ).resolves.toBe('unauthorised');
  });

  it('ignores soft bounces and emails that are not recurring invoices', async () => {
    const { service, added } = setup();
    const auth = basic('postmark', 's3cret');
    await expect(
      service.receive(auth, {
        ...hardBounce,
        Type: 'SoftBounce',
        Inactive: false,
      }),
    ).resolves.toBe('ignored');
    await expect(
      service.receive(auth, { ...hardBounce, Metadata: {} }),
    ).resolves.toBe('not_recurring');
    await expect(
      service.receive(auth, {
        ...hardBounce,
        Metadata: { 'stewardry-org': 'org-x', 'stewardry-invoice': '42' },
      }),
    ).resolves.toBe('not_recurring');
    expect(added).toEqual([]);
  });
});
