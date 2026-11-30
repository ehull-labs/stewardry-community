import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { ClsService } from 'nestjs-cls';
import {
  app,
  AuthorizationHeader,
  authenticatedUserId,
  orgainzationId,
} from './init-app-test';
import { accountIdByCode } from './_utils/accounts';
import { inTenantDatabase } from './_utils/tenant-migrations';
import { MailTransporter } from '../src/modules/Mail/MailTransporter.service';
import { SaleInvoicePdf } from '../src/modules/SaleInvoices/queries/SaleInvoicePdf.service';
import { OverdueReminderClock } from '../src/modules/OverdueReminders/OverdueReminderClock';
import { OverdueReminderRunner } from '../src/modules/OverdueReminders/OverdueReminderRunner.service';

jest.setTimeout(240_000);
jest.retryTimes(0);

/*
 * Overdue reminders (#119): off until the organisation turns them on, then
 * 3 days after the due date, every 7 days, at most 3, at 09:00 in the
 * organisation's time zone (Europe/London here). The clock is fixed, years
 * ahead, so the dates are known. The PDF and the mail transport are faked:
 * the CI runner has no Gotenberg or SMTP.
 */
let itemId: number;
/** The invoice already overdue when reminders were turned on. */
let oldDebtId: number;

const PDF = Buffer.from('%PDF-1.4 reminder');

const api = () => request(app.getHttpServer());
const authed = (req: request.Test) =>
  req
    .set('organization-id', orgainzationId)
    .set('Authorization', AuthorizationHeader);

const clock = () => app.get(OverdueReminderClock);
const setClock = (iso: string) => {
  clock().now = () => new Date(iso);
};
const originalNow = OverdueReminderClock.prototype.now;

/** Runs the reminders the way the queued job does. */
const runDue = async (): Promise<number> => {
  const cls = app.get(ClsService);
  return cls.run(async () => {
    cls.set('organizationId', orgainzationId);
    cls.set('userId', authenticatedUserId);
    // @UseCls() on the processor does this.
    await cls.resolveProxyProviders();
    return app.get(OverdueReminderRunner).runDue();
  });
};

let sent: any[] = [];

const setSetting = (key: string, value: unknown) =>
  authed(api().put('/settings'))
    .send({ options: [{ group: 'sales_invoices', key, value }] })
    .expect(200);

const customer = async (email: string | null = 'client@example.com') => {
  const res = await authed(api().post('/customers'))
    .send({
      displayName: `Customer ${faker.string.alphanumeric(8)}`,
      customerType: 'business',
      currencyCode: 'GBP',
      ...(email ? { email } : {}),
    })
    .expect(201);
  return res.body.id as number;
};

/** A delivered £100 invoice due on the given date. */
const overdueInvoice = async (
  dueDate: string,
  email: string | null = 'client@example.com',
) => {
  const customerId = await customer(email);
  const res = await authed(api().post('/sale-invoices'))
    .send({
      customerId,
      invoiceDate: dueDate,
      dueDate,
      invoiceNo: faker.string.uuid(),
      delivered: true,
      entries: [{ index: 1, itemId, quantity: 1, rate: 100 }],
    })
    .expect(201);
  return { id: res.body.id as number, customerId };
};

const invoiceOf = async (id: number) =>
  (await authed(api().get(`/sale-invoices/${id}`)).expect(200)).body;

const remindersOf = (invoiceId: number) =>
  inTenantDatabase(orgainzationId, (knex) =>
    knex('audit_logs')
      .where({ subject: 'SaleInvoice', subjectId: invoiceId })
      .where('action', 'reminder_sent'),
  );

const sentTo = (address: string) =>
  sent.filter((mail) => [].concat(mail.to).includes(address));

beforeAll(async () => {
  const item = await authed(api().post('/items'))
    .send({
      type: 'service',
      name: `Service ${Date.now()}-${faker.string.alphanumeric(4)}`,
      sellable: true,
      sellAccountId: await accountIdByCode('50002'),
      sellPrice: 100,
    })
    .expect(201);
  itemId = parseInt(item.body.id, 10);

  jest
    .spyOn(SaleInvoicePdf.prototype, 'getSaleInvoicePdf')
    .mockImplementation(async () => [PDF, 'invoice']);
  jest
    .spyOn(app.get(MailTransporter), 'send')
    .mockImplementation(async (mail) => {
      sent.push(mail.mailOptions);
      return {} as any;
    });
});

beforeEach(() => {
  sent = [];
});

afterAll(() => {
  clock().now = originalNow;
  jest.restoreAllMocks();
});

describe('Overdue reminders (e2e)', () => {
  it('sends nothing while the setting is off', async () => {
    setClock('2031-03-04T10:00:00Z');
    const { id } = await overdueInvoice('2031-03-01');
    oldDebtId = id;

    expect(await runDue()).toBe(0);
    expect(sent).toEqual([]);
    expect((await invoiceOf(id)).reminders_sent).toBe(0);
  });

  it('once on, sends one reminder 3 days overdue with the PDF, and records it', async () => {
    await setSetting('overdue_reminders', true);
    setClock('2031-04-01T10:00:00Z');
    const email = `a-${faker.string.alphanumeric({ length: 6, casing: 'lower' })}@example.com`;
    const { id } = await overdueInvoice('2031-03-29', email);

    // 08:30 in London (BST): not yet.
    setClock('2031-04-01T07:30:00Z');
    await runDue();
    expect(sentTo(email)).toEqual([]);

    // 09:30 in London.
    setClock('2031-04-01T08:30:00Z');
    await runDue();

    const mails = sentTo(email);
    expect(mails).toHaveLength(1);
    expect(mails[0].subject).toMatch(/^Reminder: invoice .+ is overdue$/);
    expect(mails[0].text).toContain('overdue by 3 days');
    expect(mails[0].text).toMatch(/Balance due:\s+£100\.00/);
    expect(mails[0].text).toMatch(/\/payment\//);
    expect(mails[0].attachments).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ filename: 'invoice.pdf', content: PDF }),
      ]),
    );

    const invoice = await invoiceOf(id);
    expect(invoice.reminders_sent).toBe(1);
    expect(invoice.last_reminder_on_formatted).toBeTruthy();

    const activity = await remindersOf(id);
    expect(activity).toHaveLength(1);
    const metadata =
      typeof activity[0].metadata === 'string'
        ? JSON.parse(activity[0].metadata)
        : activity[0].metadata;
    expect(metadata).toMatchObject({
      reminderNumber: 1,
      overdueDays: 3,
      to: [email],
    });
  });

  it('sends nothing for an invoice already overdue when reminders went on', async () => {
    // Turned on with the clock at 4 March; the invoice fell due on 1 March.
    setClock('2031-04-02T09:00:00Z');
    await runDue();

    expect((await invoiceOf(oldDebtId)).reminders_sent).toBe(0);
    expect(await remindersOf(oldDebtId)).toEqual([]);
  });

  it('sends nothing on a second run the same day', async () => {
    const email = `b-${faker.string.alphanumeric({ length: 6, casing: 'lower' })}@example.com`;
    setClock('2031-05-04T09:00:00Z');
    const { id } = await overdueInvoice('2031-05-01', email);

    await runDue();
    setClock('2031-05-04T15:00:00Z');
    await runDue();
    setClock('2031-05-04T22:30:00Z');
    await runDue();

    expect(sentTo(email)).toHaveLength(1);
    expect((await invoiceOf(id)).reminders_sent).toBe(1);
  });

  it('sends once when runs overlap', async () => {
    const email = `c-${faker.string.alphanumeric({ length: 6, casing: 'lower' })}@example.com`;
    setClock('2031-06-04T09:00:00Z');
    const { id } = await overdueInvoice('2031-06-01', email);

    await Promise.all([runDue(), runDue(), runDue()]);

    expect(sentTo(email)).toHaveLength(1);
    expect((await invoiceOf(id)).reminders_sent).toBe(1);
    expect(await remindersOf(id)).toHaveLength(1);
  });

  it('follows the schedule: days 3, 10 and 17, never a fourth', async () => {
    const email = `d-${faker.string.alphanumeric({ length: 6, casing: 'lower' })}@example.com`;
    setClock('2031-07-01T09:00:00Z');
    const { id } = await overdueInvoice('2031-07-01', email);

    for (const day of ['04', '05', '11', '12', '18', '25', '31']) {
      setClock(`2031-07-${day}T09:00:00Z`);
      await runDue();
    }
    expect(sentTo(email)).toHaveLength(3);
    expect((await invoiceOf(id)).reminders_sent).toBe(3);
    expect(await remindersOf(id)).toHaveLength(3);
  });

  it('sends nothing to a muted invoice, and resumes once unmuted', async () => {
    const email = `e-${faker.string.alphanumeric({ length: 6, casing: 'lower' })}@example.com`;
    setClock('2031-08-04T09:00:00Z');
    const { id } = await overdueInvoice('2031-08-01', email);

    await authed(api().post(`/sale-invoices/${id}/mute-reminders`)).expect(200);
    expect((await invoiceOf(id)).reminders_muted).toBe(true);
    await runDue();
    expect(sentTo(email)).toEqual([]);

    await authed(api().post(`/sale-invoices/${id}/unmute-reminders`)).expect(
      200,
    );
    expect((await invoiceOf(id)).reminders_muted).toBe(false);
    await runDue();
    expect(sentTo(email)).toHaveLength(1);
  });

  it('sends nothing for a paid invoice', async () => {
    const email = `f-${faker.string.alphanumeric({ length: 6, casing: 'lower' })}@example.com`;
    setClock('2031-09-04T09:00:00Z');
    const { id, customerId } = await overdueInvoice('2031-09-01', email);
    await authed(api().post('/payments-received'))
      .send({
        customerId,
        paymentDate: '2031-09-02',
        exchangeRate: 1,
        depositAccountId: await accountIdByCode('10001'),
        paymentReceiveNo: faker.string.uuid(),
        entries: [{ index: 1, invoiceId: id, paymentAmount: 100 }],
      })
      .expect(201);
    expect((await invoiceOf(id)).due_amount).toBe(0);

    await runDue();
    expect(sentTo(email)).toEqual([]);
    expect(await remindersOf(id)).toEqual([]);
  });

  it('refuses a schedule out of range', async () => {
    await authed(api().put('/settings'))
      .send({
        options: [
          { group: 'sales_invoices', key: 'overdue_reminder_limit', value: 0 },
        ],
      })
      .expect(400);
    await authed(api().put('/settings'))
      .send({
        options: [
          {
            group: 'sales_invoices',
            key: 'overdue_reminder_every_days',
            value: 2.5,
          },
        ],
      })
      .expect(400);
  });

  it('skips a customer with no email address', async () => {
    setClock('2031-10-04T09:00:00Z');
    const { id } = await overdueInvoice('2031-10-01', null);

    await runDue();
    expect((await invoiceOf(id)).reminders_sent).toBe(0);
    expect(await remindersOf(id)).toEqual([]);
  });
  it('turned off and on again, starts from the new day', async () => {
    const email = `g-${faker.string.alphanumeric({ length: 6, casing: 'lower' })}@example.com`;
    await setSetting('overdue_reminders', false);
    setClock('2031-11-02T09:00:00Z');
    const { id: before } = await overdueInvoice('2031-11-01', email);
    await setSetting('overdue_reminders', true);
    const { id: after } = await overdueInvoice('2031-11-02', email);

    setClock('2031-11-05T09:00:00Z');
    await runDue();

    expect((await invoiceOf(before)).reminders_sent).toBe(0);
    expect((await invoiceOf(after)).reminders_sent).toBe(1);
    expect(sentTo(email)).toHaveLength(1);
  });

  it('refuses a client setting the day reminders went on', async () => {
    await authed(api().put('/settings'))
      .send({
        options: [
          {
            group: 'sales_invoices',
            key: 'overdue_reminders_since',
            value: '2020-01-01',
          },
        ],
      })
      .expect((res) => expect(res.status).toBeGreaterThanOrEqual(400));
  });
});
