import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app } from './init-app-test';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

jest.setTimeout(600_000);

/*
 * Sole traders and partnerships can mark an expense account disallowable
 * and give it a business use percentage, 100% unless set. Limited companies
 * and LLPs cannot, and neither can income or balance sheet accounts.
 */
const api = () => request(app.getHttpServer());
const authed = (org: OnboardedOrg, req: request.Test) =>
  req
    .set('organization-id', org.organizationId)
    .set('Authorization', org.authorization);

const accountBody = (overrides: Record<string, unknown>) => ({
  name: `${faker.finance.accountName()} ${Date.now()}-${faker.string.alphanumeric(4)}`,
  ...overrides,
});

const createAccount = (org: OnboardedOrg, body: Record<string, unknown>) =>
  authed(org, api().post('/accounts')).send(accountBody(body));

const getAccount = async (org: OnboardedOrg, id: number) =>
  (await authed(org, api().get(`/accounts/${id}`)).expect(200)).body;

const editAccount = (
  org: OnboardedOrg,
  account: any,
  changes: Record<string, unknown>,
) =>
  authed(org, api().put(`/accounts/${account.id}`)).send({
    name: account.name,
    code: account.code,
    accountType: account.account_type,
    ...changes,
  });

const businessUse = (account: any) => ({
  disallowable: account.disallowable,
  businessUsePercent: account.business_use_percent,
});

const errorTypes = (res: request.Response) =>
  (res.body.errors ?? []).map((e: any) => e.type);

describe('Account disallowable and business use percentage (e2e)', () => {
  let soleTrader: OnboardedOrg;

  beforeAll(async () => {
    soleTrader = await createOnboardedOrg(app, {
      build: { businessType: 'sole_trader' },
    });
  });

  describe('a sole trader', () => {
    it('starts an expense account allowable at 100% business use', async () => {
      const res = await createAccount(soleTrader, {
        accountType: 'expense',
      }).expect(201);

      expect(businessUse(await getAccount(soleTrader, res.body.id))).toEqual({
        disallowable: false,
        businessUsePercent: 100,
      });
    });

    it('sets a business use percentage and disallowable on an expense account', async () => {
      const phone = await createAccount(soleTrader, {
        accountType: 'expense',
        businessUsePercent: 70,
      }).expect(201);
      const entertaining = await createAccount(soleTrader, {
        accountType: 'other-expense',
        disallowable: true,
      }).expect(201);

      expect(businessUse(await getAccount(soleTrader, phone.body.id))).toEqual({
        disallowable: false,
        businessUsePercent: 70,
      });
      expect(
        businessUse(await getAccount(soleTrader, entertaining.body.id)),
      ).toEqual({ disallowable: true, businessUsePercent: 100 });
    });

    it('changes them on edit, and keeps them when an edit leaves them out', async () => {
      const res = await createAccount(soleTrader, {
        accountType: 'expense',
        businessUsePercent: 70,
      }).expect(201);
      const account = await getAccount(soleTrader, res.body.id);

      await editAccount(soleTrader, account, {
        businessUsePercent: 0,
        disallowable: true,
      }).expect(200);
      expect(businessUse(await getAccount(soleTrader, account.id))).toEqual({
        disallowable: true,
        businessUsePercent: 0,
      });

      await editAccount(soleTrader, account, {}).expect(200);
      expect(businessUse(await getAccount(soleTrader, account.id))).toEqual({
        disallowable: true,
        businessUsePercent: 0,
      });
    });

    it.each([[-1], [101], [50.5], ['seventy']])(
      'refuses a business use percentage of %p',
      async (businessUsePercent) => {
        await createAccount(soleTrader, {
          accountType: 'expense',
          businessUsePercent,
        }).expect(400);
      },
    );

    it('refuses a disallowable that is not a boolean', async () => {
      await createAccount(soleTrader, {
        accountType: 'expense',
        disallowable: 'sometimes',
      }).expect(400);
    });

    it.each([['income'], ['other-income'], ['bank'], ['fixed-asset']])(
      'refuses them on a %s account',
      async (accountType) => {
        const disallowable = await createAccount(soleTrader, {
          accountType,
          disallowable: true,
        }).expect(400);
        const partly = await createAccount(soleTrader, {
          accountType,
          businessUsePercent: 50,
        }).expect(400);

        expect(errorTypes(disallowable)).toContain(
          'business_use_not_for_account_type',
        );
        expect(errorTypes(partly)).toContain(
          'business_use_not_for_account_type',
        );
      },
    );
  });

  it('lets a partnership set them', async () => {
    const partnership = await createOnboardedOrg(app, {
      build: { businessType: 'partnership' },
    });
    const res = await createAccount(partnership, {
      accountType: 'expense',
      businessUsePercent: 25,
      disallowable: true,
    }).expect(201);

    expect(businessUse(await getAccount(partnership, res.body.id))).toEqual({
      disallowable: true,
      businessUsePercent: 25,
    });
  });

  describe.each([['limited_company'], ['llp']])('a %s', (businessType) => {
    let org: OnboardedOrg;

    beforeAll(async () => {
      org = await createOnboardedOrg(app, { build: { businessType } });
    });

    it('cannot mark an account disallowable or set its business use', async () => {
      const disallowable = await createAccount(org, {
        accountType: 'expense',
        disallowable: true,
      }).expect(400);
      const partly = await createAccount(org, {
        accountType: 'expense',
        businessUsePercent: 70,
      }).expect(400);

      expect(errorTypes(disallowable)).toContain(
        'business_use_not_for_business_type',
      );
      expect(errorTypes(partly)).toContain(
        'business_use_not_for_business_type',
      );
    });

    it('cannot change them on edit either', async () => {
      const res = await createAccount(org, { accountType: 'expense' }).expect(
        201,
      );
      const account = await getAccount(org, res.body.id);

      const edit = await editAccount(org, account, {
        businessUsePercent: 50,
      }).expect(400);
      expect(errorTypes(edit)).toContain('business_use_not_for_business_type');
    });

    it('can send the defaults, as a form with every field does', async () => {
      const res = await createAccount(org, {
        accountType: 'expense',
        disallowable: false,
        businessUsePercent: 100,
      }).expect(201);

      expect(businessUse(await getAccount(org, res.body.id))).toEqual({
        disallowable: false,
        businessUsePercent: 100,
      });
    });
  });
});
