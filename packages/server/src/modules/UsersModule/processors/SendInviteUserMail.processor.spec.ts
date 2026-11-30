import { ClsModule, ClsService } from 'nestjs-cls';
import { Test } from '@nestjs/testing';
import { SendInviteUserMailProcessor } from './SendInviteUserMail.processor';
import { SendInviteUsersMailMessage } from '../commands/SendInviteUsersMailMessage.service';

describe('SendInviteUserMailProcessor', () => {
  const job = {
    data: {
      fromUser: {
        firstName: 'Tom',
        lastName: 'Hart',
        email: 'tom@acme.example',
      },
      invite: { email: 'sam@example.com', token: 'inv123' },
      organizationId: 'org-1',
      userId: 7,
    },
  } as any;

  beforeAll(() => {
    (global as any).__images_dirname = '/static/images';
  });

  it('fails the job when the invite mail fails to send', async () => {
    const failure = new Error('connect ECONNREFUSED 127.0.0.1:587');
    const sender = new SendInviteUsersMailMessage(
      { send: () => Promise.reject(failure) } as any,
      {
        getTenant: async () => ({ metadata: { name: 'Acme Plumbing Ltd' } }),
      } as any,
      { get: () => 'https://app.example.com' } as any,
    );
    const moduleRef = await Test.createTestingModule({
      imports: [ClsModule.forRoot({ global: true })],
      providers: [{ provide: SendInviteUsersMailMessage, useValue: sender }],
    }).compile();
    const processor = new SendInviteUserMailProcessor(
      sender,
      moduleRef.get(ClsService),
    );
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});

    await expect(processor.process(job)).rejects.toBe(failure);

    error.mockRestore();
    await moduleRef.close();
  });
});
