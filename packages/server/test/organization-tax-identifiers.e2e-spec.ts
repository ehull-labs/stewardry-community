import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app } from './init-app-test';
import { createOnboardedOrg, waitForOrganizationBuild } from './_utils/org';

jest.setTimeout(180_000);

/*
 * Tax identifiers (UTR, VAT number, company number, tax number) reach an app
 * only through the tax identifiers scope. Plain `organization:read` sees the
 * rest of the organisation; the signed-in webapp still sees everything.
 */
let organizationId: string;
let accessToken: string;

const api = () => request(app.getHttpServer());
const asUser = (req: request.Test) =>
  req
    .set('organization-id', organizationId)
    .set('Authorization', `Bearer ${accessToken}`);
const asKey = (req: request.Test, key: string) =>
  req
    .set('organization-id', organizationId)
    .set('Authorization', `Bearer ${key}`);

const keyWith = async (scopes: string[]) => {
  const res = await asUser(api().post('/api-keys/generate'))
    .send({ name: faker.string.alphanumeric(8), scopes })
    .expect(201);
  return res.body.key as string;
};

const taxIdentifiers = {
  utr: '1234567890',
  vat_number: 'GB123456789',
  company_number: '13766118',
  tax_number: 'TN-998877',
};

describe('Organisation tax identifiers by scope (e2e)', () => {
  beforeAll(async () => {
    const org = await createOnboardedOrg(app);
    organizationId = org.organizationId;
    accessToken = org.accessToken;

    await asUser(api().put('/organization'))
      .send({
        utr: '1234567890',
        vatNumber: 'GB123456789',
        companyNumber: '13766118',
        taxNumber: 'TN-998877',
      })
      .expect(200);
  }, 300_000);

  it('gives the signed-in user every tax identifier on the current organisation', async () => {
    const res = await asUser(api().get('/organization/current')).expect(200);

    expect(res.body.metadata).toMatchObject(taxIdentifiers);
  });

  it('gives an app with only organization:read the organisation without its tax identifiers', async () => {
    const key = await keyWith(['organization:read']);
    const res = await asKey(api().get('/organization/current'), key).expect(
      200,
    );

    expect(res.body.metadata.base_currency).toBe('GBP');
    for (const field of Object.keys(taxIdentifiers)) {
      expect(res.body.metadata).not.toHaveProperty(field);
    }
    expect(JSON.stringify(res.body)).not.toContain('1234567890');
    expect(JSON.stringify(res.body)).not.toContain('GB123456789');
    expect(JSON.stringify(res.body)).not.toContain('13766118');
    expect(JSON.stringify(res.body)).not.toContain('TN-998877');
  });

  it('refuses the tax identifiers route to an app with only organization:read', async () => {
    const key = await keyWith(['organization:read']);

    await asKey(
      api().get('/organization/company-profile/tax-identifiers'),
      key,
    ).expect(403);
  });

  it('gives an app with the tax identifiers scope every tax identifier through the tax identifiers route', async () => {
    const key = await keyWith(['company_tax_identifiers:read']);
    const res = await asKey(
      api().get('/organization/company-profile/tax-identifiers'),
      key,
    ).expect(200);

    expect(res.body).toMatchObject(taxIdentifiers);
  });

  it('keeps the tax identifiers on the current organisation for an app holding both scopes', async () => {
    const key = await keyWith([
      'organization:read',
      'company_tax_identifiers:read',
    ]);
    const res = await asKey(api().get('/organization/current'), key).expect(
      200,
    );

    expect(res.body.metadata).toMatchObject(taxIdentifiers);
  });

  it('keeps the tax identifiers on the current organisation for a full access key', async () => {
    const res = await asUser(api().post('/api-keys/generate'))
      .send({ name: faker.string.alphanumeric(8), fullAccess: true })
      .expect(201);
    const current = await asKey(
      api().get('/organization/current'),
      res.body.key,
    ).expect(200);

    expect(current.body.metadata).toMatchObject(taxIdentifiers);
  });

  describe('workspaces list', () => {
    const thisWorkspace = (body: any[]) =>
      body.find((w) => w.organization_id === organizationId);

    it('gives the signed-in user every tax identifier on the workspace', async () => {
      const res = await asUser(api().get('/workspaces')).expect(200);

      expect(thisWorkspace(res.body).metadata).toMatchObject(taxIdentifiers);
    });

    it('gives an app with only workspaces:read the workspace without its tax identifiers', async () => {
      const key = await keyWith(['workspaces:read']);
      const res = await asKey(api().get('/workspaces'), key).expect(200);
      const workspace = thisWorkspace(res.body);

      expect(workspace.metadata.base_currency).toBe('GBP');
      for (const field of Object.keys(taxIdentifiers)) {
        expect(workspace.metadata).not.toHaveProperty(field);
      }
    });

    it('keeps the tax identifiers on the workspace for an app holding the tax identifiers scope too', async () => {
      const key = await keyWith([
        'workspaces:read',
        'company_tax_identifiers:read',
      ]);
      const res = await asKey(api().get('/workspaces'), key).expect(200);

      expect(thisWorkspace(res.body).metadata).toMatchObject(taxIdentifiers);
    });

    describe('with a second organisation of the same user', () => {
      let otherOrganizationId: string;
      const otherTaxIdentifiers = {
        utr: '5555566666',
        vatNumber: 'GB555666777',
        companyNumber: '07654321',
        taxNumber: 'TN-OTHER-1',
      };
      const otherWorkspace = (body: any[]) =>
        body.find((w) => w.organization_id === otherOrganizationId);
      const expectNoOtherTaxIdentifiers = (body: any[]) => {
        const workspace = otherWorkspace(body);

        expect(workspace).toBeDefined();
        for (const field of Object.keys(taxIdentifiers)) {
          expect(workspace.metadata).not.toHaveProperty(field);
        }
        for (const value of Object.values(otherTaxIdentifiers)) {
          expect(JSON.stringify(body)).not.toContain(value);
        }
      };

      beforeAll(async () => {
        const created = await asUser(api().post('/workspaces'))
          .send({
            name: faker.company.name(),
            baseCurrency: 'GBP',
            location: 'GB',
            language: 'en',
            fiscalYear: 'april',
            timezone: 'Europe/London',
            businessType: 'limited_company',
          })
          .expect(200);
        otherOrganizationId = created.body.organization_id;
        await waitForOrganizationBuild(
          app,
          { organizationId, authorization: `Bearer ${accessToken}` },
          created.body.job_id,
          { path: '/workspaces/build' },
        );
        await api()
          .put('/organization')
          .set('organization-id', otherOrganizationId)
          .set('Authorization', `Bearer ${accessToken}`)
          .send(otherTaxIdentifiers)
          .expect(200);
      }, 300_000);

      it('gives the signed-in user the tax identifiers of both', async () => {
        const res = await asUser(api().get('/workspaces')).expect(200);

        expect(otherWorkspace(res.body).metadata).toMatchObject({
          utr: '5555566666',
          company_number: '07654321',
        });
      });

      it("keeps the other organisation's tax identifiers from an app holding the tax identifiers scope", async () => {
        const key = await keyWith([
          'workspaces:read',
          'company_tax_identifiers:read',
        ]);
        const res = await asKey(api().get('/workspaces'), key).expect(200);

        expect(thisWorkspace(res.body).metadata).toMatchObject(taxIdentifiers);
        expectNoOtherTaxIdentifiers(res.body);
      });

      it("keeps the other organisation's tax identifiers from a full access key", async () => {
        const full = await asUser(api().post('/api-keys/generate'))
          .send({ name: faker.string.alphanumeric(8), fullAccess: true })
          .expect(201);
        const res = await asKey(api().get('/workspaces'), full.body.key).expect(
          200,
        );

        expect(thisWorkspace(res.body).metadata).toMatchObject(taxIdentifiers);
        expectNoOtherTaxIdentifiers(res.body);
      });
    });
  });
});
