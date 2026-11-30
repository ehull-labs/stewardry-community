import { OverdueRemindersJob } from './OverdueReminders.job';
import { OverdueReminderClock } from './OverdueReminderClock';
import { SendOverdueRemindersJob } from './constants';

/** A query builder that ignores its filters and resolves to the rows. */
const rows = (result: unknown[]) => {
  const builder: any = {
    query: () => builder,
    withGraphFetched: () => builder,
    whereNotNull: () => builder,
    whereNull: () => builder,
    whereIn: () => builder,
    where: () => builder,
    then: (resolve: (value: unknown) => unknown) => resolve(result),
  };
  return builder;
};

describe('OverdueRemindersJob', () => {
  const queueAt = async (iso: string) => {
    const clock = new OverdueReminderClock();
    clock.now = () => new Date(iso);
    const added: any[] = [];
    const job = new OverdueRemindersJob(
      clock,
      { add: async (...args: unknown[]) => added.push(args) } as any,
      rows([
        {
          id: 1,
          organizationId: 'london',
          metadata: { timezone: 'Europe/London' },
        },
        {
          id: 2,
          organizationId: 'sydney',
          metadata: { timezone: 'Australia/Sydney' },
        },
        {
          id: 3,
          organizationId: 'ownerless',
          metadata: { timezone: 'Europe/London' },
        },
      ]) as any,
      rows([
        { tenantId: 1, userId: 10 },
        { tenantId: 2, userId: 20 },
      ]) as any,
    );
    const queued = await job.queueDueOrganisations();
    return { queued, added };
  };

  it('queues only the organisations where it is past 09:00', async () => {
    // 08:30 UTC in January: 08:30 in London, 19:30 in Sydney.
    const { queued, added } = await queueAt('2031-01-15T08:30:00Z');

    expect(queued).toBe(1);
    expect(added).toEqual([
      [
        SendOverdueRemindersJob,
        { organizationId: 'sydney', userId: 20 },
        expect.objectContaining({
          jobId: 'overdue-reminders-sydney-2031-01-15-19',
        }),
      ],
    ]);
  });

  it('gives each local hour its own job, so a missed hour is caught up', async () => {
    const { added } = await queueAt('2031-01-15T10:05:00Z');
    const ids = added.map(([, , options]) => options.jobId);

    expect(ids).toContain('overdue-reminders-london-2031-01-15-10');
  });
});
