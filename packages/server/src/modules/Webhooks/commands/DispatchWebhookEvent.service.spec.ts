import { DispatchWebhookEventService } from './DispatchWebhookEvent.service';

jest.mock('../utils', () => ({
  isSubscribableEvent: () => true,
  sanitizeEventPayload: (payload: unknown) => payload,
}));

const make = (
  subscriptions: Array<{ id: number; appInstallationId: number | null }>,
  allowedInstallations: number[],
) => {
  const queue = { add: jest.fn(async () => undefined) };
  const installations = {
    isAllowed: jest.fn(async (_org: string, _tenant: number, id: number) =>
      allowedInstallations.includes(id),
    ),
  };
  let nextId = 100;
  const service = new DispatchWebhookEventService(
    queue as any,
    {
      query: () => ({
        findOne: async () => ({ id: 7, organizationId: 'org-7' }),
      }),
    } as any,
    {
      query: () => ({
        where: () => ({
          modify: async () =>
            subscriptions.map((s) => ({ ...s, eventName: 'invoice.created' })),
        }),
      }),
    } as any,
    {
      query: () => ({ insert: async () => ({ id: nextId++ }) }),
    } as any,
    installations as any,
  );
  return { service, queue, installations };
};

describe('DispatchWebhookEventService and app entitlements', () => {
  it("skips an installation's subscriptions once its app isn't allowed", async () => {
    const { service, queue, installations } = make(
      [
        { id: 1, appInstallationId: null },
        { id: 2, appInstallationId: 11 },
        { id: 3, appInstallationId: 12 },
        { id: 4, appInstallationId: 12 },
      ],
      [11],
    );

    await service.dispatch('invoice.created', {}, 'org-7', 2);

    const delivered = queue.add.mock.calls.map(
      ([, job]: any) => job.subscriptionId,
    );
    expect(delivered.sort()).toEqual([1, 2]);
    expect(installations.isAllowed).toHaveBeenCalledTimes(2);
  });
});
