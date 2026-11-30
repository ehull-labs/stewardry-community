import * as request from 'supertest';
import { app, AuthorizationHeader, orgainzationId } from '../init-app-test';
import { inTenantDatabase } from './tenant-migrations';

/**
 * Helpers for the free-text line specs (#117): a line on an invoice, quote,
 * receipt or credit note with no item.
 */

/** A free-text line, booked to the given income account when one is named. */
export const freeTextLine = (
  description: string,
  extra: Record<string, unknown> = {},
) => ({
  index: 2,
  description,
  quantity: 2,
  rate: 40,
  ...extra,
});

/** The organisation's default income account, from its settings. */
export const defaultIncomeAccountId = async (): Promise<number> => {
  const res = await request(app.getHttpServer())
    .get('/settings')
    .set('organization-id', orgainzationId)
    .set('Authorization', AuthorizationHeader)
    .expect(200);
  const settings: Array<{ group: string; key: string; value: unknown }> =
    res.body.settings ?? res.body;
  const setting = settings.find(
    (s) => s.group === 'sales' && s.key === 'default_income_account',
  );
  return Number(setting?.value);
};

/** The stock movements a document wrote, read straight from its database. */
export const inventoryTransactionsOf = (
  transactionType: string,
  transactionId: number,
) =>
  inTenantDatabase(orgainzationId, (knex) =>
    knex('inventory_transactions').where({ transactionType, transactionId }),
  );

/** The document's stored lines, read straight from its database. */
export const storedLinesOf = (referenceType: string, referenceId: number) =>
  inTenantDatabase(orgainzationId, (knex) =>
    knex('items_entries')
      .where({ referenceType, referenceId: String(referenceId) })
      .orderBy('index'),
  );
