import { SendInviteUsersMailMessage } from './SendInviteUsersMailMessage.service';
import { fakeMailTransporter } from '@/modules/MailNotification/business-mail.fixtures-spec';

/** Plain text wraps at 80 columns; compare with whitespace collapsed. */
const flat = (text: string) => text.replace(/\s+/g, ' ');

describe('SendInviteUsersMailMessage', () => {
  beforeAll(() => {
    (global as any).__images_dirname = '/static/images';
  });

  const send = async () => {
    const { transporter, sent } = fakeMailTransporter();
    const service = new SendInviteUsersMailMessage(
      transporter,
      {
        getTenant: async () => ({ metadata: { name: 'Acme Plumbing Ltd' } }),
      } as any,
      { get: () => 'https://app.example.com' } as any,
    );
    await service.sendInviteMail(
      { firstName: 'Tom', lastName: 'Hart', email: 'tom@acme.example' } as any,
      { email: 'sam@example.com', token: 'inv123' } as any,
    );
    return sent[0];
  };

  it('names the organisation and the person who invited them', async () => {
    const mail = await send();

    expect(mail.to).toBe('sam@example.com');
    expect(mail.subject).toBe(
      'Tom has invited you to join Acme Plumbing Ltd on Stewardry',
    );
    expect(flat(mail.text)).toContain('Join Acme Plumbing Ltd on Stewardry');
    expect(flat(mail.text)).toContain('Tom Hart');
    expect(mail.replyTo).toBeUndefined();
  });

  it('has an Accept invitation button and link in HTML and plain text', async () => {
    const mail = await send();
    const url = 'https://app.example.com/auth/invite/inv123/accept';

    expect(mail.html).toContain(`href="${url}"`);
    expect(flat(mail.text)).toContain('Accept invitation');
    expect(flat(mail.text)).toContain(url);
  });

  it('shows the Stewardry logo, with the account footer', async () => {
    const mail = await send();

    expect(mail.html).toContain('cid:stewardry_logo');
    expect(mail.attachments).toEqual([
      expect.objectContaining({ cid: 'stewardry_logo' }),
    ]);
    expect(flat(mail.text)).toContain(
      'Tom Hart invited this address to join Acme Plumbing Ltd',
    );
    expect(flat(mail.text)).toContain('Company number 13766118');
  });

  it('never mentions Bigcapital', async () => {
    const mail = await send();

    expect(mail.html).not.toMatch(/bigcapital/i);
    expect(mail.text).not.toMatch(/bigcapital/i);
  });

  it('rejects when the mail fails to send, so the mail job fails', async () => {
    const failure = new Error('connect ECONNREFUSED 127.0.0.1:587');
    const service = new SendInviteUsersMailMessage(
      { send: () => Promise.reject(failure) } as any,
      {
        getTenant: async () => ({ metadata: { name: 'Acme Plumbing Ltd' } }),
      } as any,
      { get: () => 'https://app.example.com' } as any,
    );

    await expect(
      service.sendInviteMail(
        {
          firstName: 'Tom',
          lastName: 'Hart',
          email: 'tom@acme.example',
        } as any,
        { email: 'sam@example.com', token: 'inv123' } as any,
      ),
    ).rejects.toBe(failure);
  });
});
