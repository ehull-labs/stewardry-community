import request = require('supertest');
import { faker } from '@faker-js/faker';
import { INestApplication } from '@nestjs/common';
import { OnboardedOrg } from './org';

/** The requests a plan-limit test makes for one organisation. */
export const planTestClient = (
  app: INestApplication,
  org: OnboardedOrg,
  serviceToken: string,
) => {
  const asOwner = (
    method: 'get' | 'put' | 'post' | 'patch',
    path: string,
  ): request.Test =>
    request(app.getHttpServer())
      [method](path)
      .set('Authorization', org.authorization)
      .set('organization-id', org.organizationId);

  const billing = (method: 'get' | 'put' | 'post', path: string) =>
    request(app.getHttpServer())
      [method](`/billing-service/organizations/${org.organizationId}${path}`)
      .set('Authorization', `Bearer ${serviceToken}`);

  const setPlan = (plan: {
    features?: string[];
    limits?: Record<string, number>;
    uncountedRoles?: Array<number | string>;
  }) =>
    billing('put', '/plan')
      .send({
        plan_code: 'test',
        features: plan.features ?? [],
        limits: plan.limits ?? {},
        uncounted_roles: plan.uncountedRoles ?? [],
      })
      .expect(200);

  const usage = async (): Promise<Record<string, number>> =>
    (await billing('get', '/usage').expect(200)).body.counters;

  const accountOfType = async (accountType: string): Promise<number> => {
    const res = await asOwner('get', '/accounts').expect(200);
    const accounts = res.body.accounts ?? res.body;
    return accounts.find((account) => account.account_type === accountType).id;
  };

  const contactBody = (currencyCode: string) => ({
    customerType: 'business',
    displayName: faker.string.uuid(),
    currencyCode,
  });

  const newCustomer = async (): Promise<number> =>
    (await asOwner('post', '/customers').send(contactBody('GBP')).expect(201))
      .body.id;

  const newVendor = async (): Promise<number> =>
    (await asOwner('post', '/vendors').send(contactBody('GBP')).expect(201))
      .body.id;

  const newServiceItem = async (): Promise<number> =>
    (
      await asOwner('post', '/items')
        .send({
          name: faker.string.uuid(),
          type: 'service',
          sellable: true,
          purchasable: true,
          sellAccountId: await accountOfType('income'),
          costAccountId: await accountOfType('cost-of-goods-sold'),
          costPrice: 100,
          sellPrice: 100,
        })
        .expect(201)
    ).body.id;

  const inventoryItemBody = async () => ({
    name: faker.string.uuid(),
    type: 'inventory',
    sellable: true,
    purchasable: true,
    sellAccountId: await accountOfType('income'),
    costAccountId: await accountOfType('cost-of-goods-sold'),
    inventoryAccountId: await accountOfType('inventory'),
    costPrice: 100,
    sellPrice: 100,
  });

  const invoiceBody = (customerId: number, itemId: number) => ({
    customerId,
    invoiceDate: '2026-01-01',
    dueDate: '2026-02-01',
    invoiceNo: faker.string.uuid(),
    delivered: true,
    entries: [{ index: 1, itemId, quantity: 1, rate: 100 }],
  });

  const billBody = (vendorId: number, itemId: number) => ({
    vendorId,
    billDate: '2026-01-01',
    dueDate: '2026-02-01',
    billNumber: faker.string.alphanumeric(12),
    entries: [{ index: 1, itemId, quantity: 1, rate: 100 }],
  });

  const accountBody = (accountType: string, extra = {}) => ({
    name: faker.string.uuid(),
    accountType,
    code: faker.string.alphanumeric({ length: 6 }).toUpperCase(),
    ...extra,
  });

  return {
    asOwner,
    billing,
    setPlan,
    usage,
    accountOfType,
    contactBody,
    newCustomer,
    newVendor,
    newServiceItem,
    inventoryItemBody,
    invoiceBody,
    billBody,
    accountBody,
  };
};

export const expectLimitRefusal = (
  res: request.Response,
  payload: { limit: string; max: number; used: number },
) => {
  expect(res.status).toBe(403);
  expect(res.body.errors[0]).toMatchObject({
    type: 'PLAN_LIMIT_REACHED',
    payload,
  });
};

export const expectFeatureRefusal = (
  res: request.Response,
  feature: string,
) => {
  expect({ status: res.status, body: res.body }).toMatchObject({ status: 403 });
  expect(res.body.errors[0]).toMatchObject({
    type: 'FEATURE_NOT_IN_PLAN',
    payload: { feature },
  });
};
