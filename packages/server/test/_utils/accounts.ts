import * as request from 'supertest';
import { app, AuthorizationHeader, orgainzationId } from '../init-app-test';

const idsByOrganization = new Map<string, Map<string, number>>();

/**
 * The id of the spec file's organisation account with this code, such as
 * '50002' (sales of service income) or '40002' (cost of goods sold).
 *
 * Account ids depend on the seeded chart of accounts, so specs name accounts
 * by code instead of hard-coding ids.
 * @param {string} code
 * @returns {Promise<number>}
 */
export const accountIdByCode = async (code: string): Promise<number> => {
  let ids = idsByOrganization.get(orgainzationId);
  if (!ids) {
    const res = await request(app.getHttpServer())
      .get('/accounts')
      .set('organization-id', orgainzationId)
      .set('Authorization', AuthorizationHeader)
      .expect(200);
    const list: Array<{ id: number; code: string }> =
      res.body.accounts ?? res.body;
    ids = new Map(list.map((account) => [account.code, account.id]));
    idsByOrganization.set(orgainzationId, ids);
  }
  const id = ids.get(code);
  if (id === undefined) {
    throw new Error(`No account with code ${code} in the test organisation.`);
  }
  return id;
};
