import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app } from './init-app-test';
import { waitForOrganizationBuild } from './_utils/org';

let signinResponse = null;
let signupResponse = null;
let buildJobId: string | null = null;

jest.setTimeout(300_000);

describe('Organization (e2e)', () => {
  beforeAll(async () => {
    const signupBody = {
      firstName: faker.person.firstName(),
      lastName: faker.person.lastName(),
      email: faker.internet.email(),
      password: '1231231234',
    };
    signupResponse = await request(app.getHttpServer())
      .post('/auth/signup')
      .send(signupBody);

    signinResponse = await request(app.getHttpServer())
      .post('/auth/signin')
      .send({
        email: signupBody.email,
        password: signupBody.password,
      });
  });

  it('/organization (POST)', async () => {
    const res = await request(app.getHttpServer())
      .post('/organization/build')
      .set('Accept', 'application/json')
      .set('Content-Type', 'application/json')
      .set('Authorization', `Bearer ${signinResponse.body.access_token}`)
      .set('organization-id', signupResponse.body.organization_id)
      .send({
        name: 'BIGCAPITAL, INC',
        baseCurrency: 'USD',
        location: 'US',
        language: 'en',
        fiscalYear: 'march',
        timezone: 'US/Central',
      })
      .expect(200);
    buildJobId = String(res.body.data.job_id);
  });

  it('/organization (GET)', () => {
    return request(app.getHttpServer())
      .get('/organization/current')
      .set('Accept', 'application/json')
      .set('Content-Type', 'application/json')
      .set('Authorization', `Bearer ${signinResponse.body.access_token}`)
      .set('organization-id', signupResponse.body.organization_id)
      .send()
      .expect(200);
  });

  it('/organization (PUT)', async () => {
    // The update needs the organisation's database, which the build job
    // creates after the build request has returned.
    await waitForOrganizationBuild(
      app,
      {
        organizationId: signupResponse.body.organization_id,
        authorization: `Bearer ${signinResponse.body.access_token}`,
      },
      buildJobId,
    );
    return request(app.getHttpServer())
      .put('/organization')
      .set('Accept', 'application/json')
      .set('Content-Type', 'application/json')
      .set('Authorization', `Bearer ${signinResponse.body.access_token}`)
      .set('organization-id', signupResponse.body.organization_id)
      .send({
        name: 'BIGCAPITAL, INC',
        baseCurrency: 'USD',
        location: 'US',
        language: 'en',
        fiscalYear: 'march',
        timezone: 'US/Central',
      })
      .expect(200);
  });
});
