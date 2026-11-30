import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app } from './init-app-test';
import { createOnboardedOrg } from './_utils/org';

jest.setTimeout(180_000);
jest.retryTimes(0);

/*
 * Recurring Profiles (#35): the saved invoice, its schedule and its
 * lifecycle. The runner that makes invoices from them comes separately.
 */
let organizationId: string;
let accessToken: string;
let customerId: number;
let itemId: number;

const api = () => request(app.getHttpServer());
const authed = (req: request.Test) =>
  req
    .set('organization-id', organizationId)
    .set('Authorization', `Bearer ${accessToken}`);

// Dates well clear of today, whatever day the spec runs.
const nextYear = new Date().getUTCFullYear() + 1;

const profile = (overrides: Record<string, unknown> = {}) => ({
  customerId,
  unit: 'month',
  interval: 1,
  startDate: `${nextYear}-01-31`,
  dueDays: 14,
  invoiceMessage: 'Thank you for your business.',
  entries: [
    { itemId, quantity: 1, rate: 250, description: 'Monthly bookkeeping' },
  ],
  ...overrides,
});

const errorType = (res: request.Response) => res.body.errors?.[0]?.type;

beforeAll(async () => {
  const org = await createOnboardedOrg(app);
  organizationId = org.organizationId;
  accessToken = org.accessToken;

  const accounts = await authed(api().get('/accounts')).expect(200);
  const rows = accounts.body.accounts ?? accounts.body.data ?? accounts.body;
  const byCode = Object.fromEntries(rows.map((a: any) => [a.code, a.id]));

  const customer = await authed(api().post('/customers'))
    .send({
      displayName: faker.company.name(),
      customerType: 'business',
      currencyCode: 'GBP',
    })
    .expect(201);
  customerId = customer.body.id;

  const item = await authed(api().post('/items'))
    .send({
      name: `Bookkeeping ${Date.now()}`,
      type: 'service',
      sellable: true,
      purchasable: true,
      sellAccountId: byCode['50002'],
      costAccountId: byCode['40002'],
    })
    .expect(201);
  itemId = parseInt(item.body.id, 10);
});

describe('Recurring invoices (e2e)', () => {
  it('saves a profile as a draft-making monthly schedule from its start date', async () => {
    const created = await authed(api().post('/recurring-invoices'))
      .send(profile())
      .expect(201);

    expect(created.body).toMatchObject({
      customer_id: customerId,
      action: 'draft',
      due_days: 14,
      unit: 'month',
      interval: 1,
      start_date: `${nextYear}-01-31`,
      status: 'active',
      next_occurrence_index: 0,
      next_occurrence_date: `${nextYear}-01-31`,
      invoices_made: 0,
    });
    expect(created.body.currency_code).toBeTruthy();

    const shown = await authed(
      api().get(`/recurring-invoices/${created.body.id}`),
    ).expect(200);
    expect(shown.body.entries).toHaveLength(1);
    expect(shown.body.entries[0]).toMatchObject({
      item_id: itemId,
      quantity: 1,
      rate: 250,
      description: 'Monthly bookkeeping',
    });
    // The drawer shows each line's item by name.
    expect(shown.body.entries[0].item).toMatchObject({ id: itemId });
    expect(shown.body.occurrences).toEqual([]);

    const listed = await authed(api().get('/recurring-invoices')).expect(200);
    expect(
      listed.body.recurring_invoices.map((each: any) => each.id),
    ).toContain(created.body.id);
  });

  it('refuses a start date in the past', async () => {
    const res = await authed(api().post('/recurring-invoices'))
      .send(profile({ startDate: '2020-01-01' }))
      .expect(400);
    expect(errorType(res)).toBe('RECURRING_START_DATE_IN_PAST');
  });

  it('refuses an end date before the start date', async () => {
    const res = await authed(api().post('/recurring-invoices'))
      .send(profile({ endDate: `${nextYear}-01-01` }))
      .expect(400);
    expect(errorType(res)).toBe('RECURRING_END_BEFORE_START');
  });

  it('refuses a date that is not on the calendar', async () => {
    const res = await authed(api().post('/recurring-invoices'))
      .send(profile({ startDate: `${nextYear}-02-30` }))
      .expect(400);
    expect(errorType(res)).toBe('RECURRING_DATE_INVALID');
  });

  it('applies an edit to future occurrences, replacing the lines', async () => {
    const created = await authed(api().post('/recurring-invoices'))
      .send(profile())
      .expect(201);

    const edited = await authed(
      api().put(`/recurring-invoices/${created.body.id}`),
    )
      .send(
        profile({
          interval: 3,
          action: 'post_and_email',
          entries: [
            { itemId, quantity: 2, rate: 100 },
            { itemId, quantity: 1, rate: 50, description: 'Payroll' },
          ],
        }),
      )
      .expect(200);
    expect(edited.body).toMatchObject({
      interval: 3,
      action: 'post_and_email',
      next_occurrence_date: `${nextYear}-01-31`,
    });

    const shown = await authed(
      api().get(`/recurring-invoices/${created.body.id}`),
    ).expect(200);
    expect(
      shown.body.entries.map((entry: any) => [entry.quantity, entry.rate]),
    ).toEqual([
      [2, 100],
      [1, 50],
    ]);
  });

  it('pauses, refuses a second pause, and resumes at a future date', async () => {
    const created = await authed(api().post('/recurring-invoices'))
      .send(profile())
      .expect(201);
    const id = created.body.id;

    const paused = await authed(
      api().post(`/recurring-invoices/${id}/pause`),
    ).expect(201);
    expect(paused.body.status).toBe('paused');

    const again = await authed(
      api().post(`/recurring-invoices/${id}/pause`),
    ).expect(400);
    expect(errorType(again)).toBe('RECURRING_PROFILE_NOT_ACTIVE');

    // Editing a paused profile leaves it paused.
    await authed(api().put(`/recurring-invoices/${id}`))
      .send(profile({ dueDays: 30 }))
      .expect(200)
      .expect((res) => expect(res.body.status).toBe('paused'));

    const resumed = await authed(
      api().post(`/recurring-invoices/${id}/resume`),
    ).expect(201);
    expect(resumed.body).toMatchObject({
      status: 'active',
      next_occurrence_date: `${nextYear}-01-31`,
    });
  });

  it('stays active for a single occurrence that ends on its start date', async () => {
    // The one occurrence has not been made yet, so it is not finished.
    const created = await authed(api().post('/recurring-invoices'))
      .send(
        profile({
          unit: 'week',
          startDate: `${nextYear}-03-01`,
          endDate: `${nextYear}-03-01`,
        }),
      )
      .expect(201);
    expect(created.body).toMatchObject({
      status: 'active',
      next_occurrence_date: `${nextYear}-03-01`,
    });
  });

  it('deletes a profile', async () => {
    const created = await authed(api().post('/recurring-invoices'))
      .send(profile())
      .expect(201);

    await authed(api().delete(`/recurring-invoices/${created.body.id}`)).expect(
      200,
    );
    await authed(api().get(`/recurring-invoices/${created.body.id}`)).expect(
      404,
    );
  });
});
