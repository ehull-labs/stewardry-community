import * as request from 'supertest';
import * as moment from 'moment';
import { ClsService } from 'nestjs-cls';
import { app } from './init-app-test';
import { createOnboardedOrg } from './_utils/org';
import { RecurringClock } from '../src/modules/RecurringInvoices/RecurringClock';
import { RecurringInvoiceRunner } from '../src/modules/RecurringInvoices/RecurringInvoiceRunner.service';

jest.setTimeout(240_000);

// Read when the app's config loads in beforeAll, for the bounce webhook.
process.env.POSTMARK_WEBHOOK_TOKEN = 'bounce-test-token';
jest.retryTimes(0);

/*
 * The runner (#35): Occurrences make their invoices at 06:00 in the
 * organisation's time zone (Europe/London here), missed ones are caught up in
 * order, and a failure pauses the profile. The clock is fixed so the dates
 * are known; they are years ahead, so the start dates are never in the past.
 */
let organizationId: string;
let accessToken: string;
let userId: number;
let itemId: number;

const api = () => request(app.getHttpServer());
const authed = (req: request.Test) =>
  req
    .set('organization-id', organizationId)
    .set('Authorization', `Bearer ${accessToken}`);

const clock = () => app.get(RecurringClock);
const setClock = (iso: string) => {
  clock().now = () => new Date(iso);
};
const originalNow = RecurringClock.prototype.now;

/** Runs the due invoices the way the queued job does. */
const runDue = async () => {
  const cls = app.get(ClsService);
  await cls.run(async () => {
    cls.set('organizationId', organizationId);
    cls.set('userId', userId);
    // @UseCls() on the processor does this.
    await cls.resolveProxyProviders();
    await app.get(RecurringInvoiceRunner).runDue();
  });
};

const customer = async (email?: string) => {
  const res = await authed(api().post('/customers'))
    .send({
      displayName: `Customer ${Date.now()}-${Math.random()}`,
      customerType: 'business',
      currencyCode: 'GBP',
      ...(email ? { email } : {}),
    })
    .expect(201);
  return res.body.id as number;
};

const createProfile = (overrides: Record<string, unknown>) =>
  authed(api().post('/recurring-invoices'))
    .send({
      unit: 'month',
      dueDays: 14,
      action: 'post',
      entries: [{ itemId, quantity: 2, rate: 125, description: 'Retainer' }],
      ...overrides,
    })
    .expect(201);

const invoicesOf = async (profileId: number) => {
  const res = await authed(
    api().get(`/recurring-invoices/${profileId}/invoices`),
  ).expect(200);
  return res.body.sale_invoices as any[];
};

const profileOf = async (profileId: number) =>
  (await authed(api().get(`/recurring-invoices/${profileId}`)).expect(200))
    .body;

// Invoice dates come back as the instant of local midnight; read them back
// in local time, as the app does.
const day = (value: string) => moment(value).format('YYYY-MM-DD');

beforeAll(async () => {
  const org = await createOnboardedOrg(app);
  organizationId = org.organizationId;
  accessToken = org.accessToken;
  userId = org.userId;

  const accounts = await authed(api().get('/accounts')).expect(200);
  const rows = accounts.body.accounts ?? accounts.body.data ?? accounts.body;
  const byCode = Object.fromEntries(rows.map((a: any) => [a.code, a.id]));
  const item = await authed(api().post('/items'))
    .send({
      name: `Retainer ${Date.now()}`,
      type: 'service',
      sellable: true,
      purchasable: true,
      sellAccountId: byCode['50002'],
      costAccountId: byCode['40002'],
    })
    .expect(201);
  itemId = parseInt(item.body.id, 10);
});

afterAll(() => {
  clock().now = originalNow;
});

describe('Recurring invoice runner (e2e)', () => {
  it('makes the first invoice on save when it starts today after 06:00', async () => {
    setClock('2031-01-31T10:00:00Z');
    const customerId = await customer();
    const created = await createProfile({
      customerId,
      startDate: '2031-01-31',
    });

    expect(created.body).toMatchObject({
      status: 'active',
      invoices_made: 1,
      next_occurrence_date: '2031-02-28',
    });
    const [invoice, ...rest] = await invoicesOf(created.body.id);
    expect(rest).toEqual([]);
    expect(day(invoice.invoice_date)).toBe('2031-01-31');
    expect(day(invoice.due_date)).toBe('2031-02-14');
    // Its payment terms are the profile's due days.
    expect(invoice.payment_terms_days).toBe(14);
    expect(invoice.recurring_profile_id).toBe(created.body.id);
    // "Post": the invoice is posted, not left as a draft.
    expect(invoice.delivered_at).toBeTruthy();
    expect(invoice.invoice_no).toBeTruthy();
  });

  it('waits until 06:00 on a profile that starts today', async () => {
    setClock('2031-06-02T04:30:00Z'); // 05:30 in London (BST).
    const customerId = await customer();
    const created = await createProfile({
      customerId,
      startDate: '2031-06-02',
    });
    expect(created.body.invoices_made).toBe(0);

    setClock('2031-06-02T05:30:00Z'); // 06:30 in London.
    await runDue();
    expect((await profileOf(created.body.id)).invoices_made).toBe(1);
  });

  it('catches up missed occurrences in order, and never makes one twice', async () => {
    setClock('2031-03-01T09:00:00Z');
    const customerId = await customer();
    const created = await createProfile({
      customerId,
      startDate: '2031-03-31',
      action: 'draft',
    });
    expect(created.body.invoices_made).toBe(0);

    // Down until mid-June: 31 Mar, 30 Apr and 31 May are due.
    setClock('2031-06-15T09:00:00Z');
    await runDue();
    await runDue();

    const invoices = await invoicesOf(created.body.id);
    expect(invoices.map((each) => day(each.invoice_date)).sort()).toEqual([
      '2031-03-31',
      '2031-04-30',
      '2031-05-31',
    ]);
    // "Draft": nothing is posted.
    expect(invoices.every((each) => !each.delivered_at)).toBe(true);
    expect(new Set(invoices.map((each) => each.invoice_no)).size).toBe(3);

    const shown = await profileOf(created.body.id);
    expect(shown).toMatchObject({
      status: 'active',
      invoices_made: 3,
      next_occurrence_date: '2031-06-30',
    });
    expect(shown.occurrences).toHaveLength(3);
  });

  it('moves the schedule on once when two runs make the same occurrence', async () => {
    // Saving a profile and the hourly job can both run it at once.
    setClock('2031-09-01T09:00:00Z');
    const customerId = await customer();
    const created = await createProfile({
      customerId,
      startDate: '2031-09-30',
      action: 'draft',
    });
    expect(created.body.invoices_made).toBe(0);

    setClock('2031-09-30T09:00:00Z');
    await Promise.all([runDue(), runDue(), runDue()]);

    const invoices = await invoicesOf(created.body.id);
    expect(invoices.map((each) => day(each.invoice_date))).toEqual([
      '2031-09-30',
    ]);
    expect(await profileOf(created.body.id)).toMatchObject({
      status: 'active',
      invoices_made: 1,
      next_occurrence_date: '2031-10-30',
    });
  });

  it('finishes once it has made its set number of invoices', async () => {
    setClock('2031-07-01T09:00:00Z');
    const customerId = await customer();
    const created = await createProfile({
      customerId,
      startDate: '2031-07-01',
      unit: 'week',
      invoicesLimit: 2,
    });
    expect(created.body.invoices_made).toBe(1);

    setClock('2031-08-01T09:00:00Z');
    await runDue();

    expect(await profileOf(created.body.id)).toMatchObject({
      status: 'finished',
      invoices_made: 2,
      next_occurrence_date: null,
    });
    expect(await invoicesOf(created.body.id)).toHaveLength(2);
  });

  it('pauses on a failure, records why, and run now tries again', async () => {
    setClock('2031-09-01T09:00:00Z');
    // "Post and email" to a customer with no email address fails.
    const customerId = await customer();
    const created = await createProfile({
      customerId,
      startDate: '2031-09-01',
      action: 'post_and_email',
    });

    const shown = await profileOf(created.body.id);
    expect(shown.status).toBe('paused');
    expect(shown.invoices_made).toBe(0);
    expect(shown.occurrences).toHaveLength(1);
    expect(shown.occurrences[0]).toMatchObject({
      occurrence_date: '2031-09-01',
      status: 'failed',
    });
    expect(shown.occurrences[0].failure_reason).toMatch(/no email address/);
    expect(await invoicesOf(created.body.id)).toEqual([]);

    // A paused profile makes nothing when the runner comes round.
    setClock('2031-10-15T09:00:00Z');
    await runDue();
    expect(await invoicesOf(created.body.id)).toEqual([]);

    // Run now tries the failed one again; it still fails, and says so.
    const retried = await authed(
      api().post(`/recurring-invoices/${created.body.id}/run-now`),
    ).expect(201);
    expect(retried.body).toMatchObject({ status: 'failed' });

    // Run now on a profile with nothing failed is refused.
    setClock('2031-11-01T09:00:00Z');
    const healthy = await createProfile({
      customerId,
      startDate: '2031-11-01',
    });
    const refused = await authed(
      api().post(`/recurring-invoices/${healthy.body.id}/run-now`),
    ).expect(400);
    expect(refused.body.errors[0].type).toBe('RECURRING_NOTHING_FAILED');
  });

  it('keeps the invoices when the profile is deleted', async () => {
    setClock('2031-12-01T09:00:00Z');
    const customerId = await customer();
    const created = await createProfile({
      customerId,
      startDate: '2031-12-01',
    });
    const [invoice] = await invoicesOf(created.body.id);

    await authed(api().delete(`/recurring-invoices/${created.body.id}`)).expect(
      200,
    );
    const kept = await authed(api().get(`/sale-invoices/${invoice.id}`)).expect(
      200,
    );
    expect(kept.body.recurring_profile_id ?? null).toBeNull();
  });

  it('fails the occurrence and pauses the profile when Postmark reports a hard bounce (#102)', async () => {
    setClock('2032-01-05T09:00:00Z');
    const customerId = await customer('accounts@acme.example');
    const created = await createProfile({
      customerId,
      startDate: '2032-01-05',
    });
    const [invoice] = await invoicesOf(created.body.id);
    expect(invoice).toBeTruthy();

    const bounce = {
      ID: Date.now(),
      RecordType: 'Bounce',
      Type: 'HardBounce',
      Inactive: true,
      Email: 'accounts@acme.example',
      Description: 'The server was unable to deliver your message.',
      Metadata: {
        'stewardry-org': organizationId,
        'stewardry-invoice': String(invoice.id),
      },
    };
    const basic = (password: string) =>
      `Basic ${Buffer.from(`postmark:${password}`).toString('base64')}`;

    // Without the webhook's password it's refused.
    await api()
      .post('/webhooks/postmark/bounce')
      .set('Authorization', basic('wrong'))
      .send(bounce)
      .expect(401);

    const accepted = await api()
      .post('/webhooks/postmark/bounce')
      .set('Authorization', basic('bounce-test-token'))
      .send(bounce)
      .expect(200);
    expect(accepted.body.outcome).toBe('queued');

    // The queued job records it in the organisation.
    let shown = await profileOf(created.body.id);
    for (let i = 0; i < 40 && shown.status !== 'paused'; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      shown = await profileOf(created.body.id);
    }
    expect(shown.status).toBe('paused');
    expect(shown.occurrences[0]).toMatchObject({
      status: 'failed',
      sale_invoice_id: invoice.id,
    });
    expect(shown.occurrences[0].failure_reason).toMatch(
      /email to accounts@acme\.example bounced/,
    );
    // The invoice it made is kept.
    expect(await invoicesOf(created.body.id)).toHaveLength(1);
  });
});
