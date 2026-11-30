import { ServiceError } from '@/modules/Items/ServiceError';
import { InviteTenantUserService } from './InviteUser.service';
import { SendBulkInvitesService } from './SendBulkInvites.service';

const invites = (...emails: string[]) => ({
  invites: emails.map((email) => ({ email, roleId: 1 })),
});

const serviceFailingWith = (error: Error) =>
  new SendBulkInvitesService({
    sendInvite: jest.fn().mockRejectedValue(error),
  } as unknown as InviteTenantUserService);

describe('SendBulkInvitesService', () => {
  it('passes on why a refused invite was refused', async () => {
    const payload = { limit: 'members', max: 2, used: 2 };
    const service = serviceFailingWith(
      new ServiceError('PLAN_LIMIT_REACHED', 'At the limit.', payload, 403),
    );

    const { failedInvites } = await service.sendBulkInvites(
      invites('a@example.test'),
    );

    expect(failedInvites).toEqual([
      {
        email: 'a@example.test',
        error: 'At the limit.',
        code: 'PLAN_LIMIT_REACHED',
        payload,
      },
    ]);
  });

  it('gives only the message for a failure with no code', async () => {
    const service = serviceFailingWith(new Error('The mail queue is down.'));

    const { failedInvites } = await service.sendBulkInvites(
      invites('a@example.test'),
    );

    expect(failedInvites).toEqual([
      { email: 'a@example.test', error: 'The mail queue is down.' },
    ]);
  });
});
