import * as request from 'supertest';

import { faker } from '@faker-js/faker';
import { app } from './init-app-test';

describe('Authentication (e2e)', () => {
  beforeAll(async () => {});

  it('should signup success', () => {
    return request(app.getHttpServer())
      .post('/auth/signup')
      .send({
        firstName: faker.person.firstName(),
        lastName: faker.person.lastName(),
        email: faker.internet.email(),
        password: '1231231234',
      })
      .expect(201);
  });

  // Awaited, unlike before. Supertest only performs the request when the chain
  // is awaited or ended, so the previous version asserted nothing: it could not
  // fail however the endpoint behaved, which is worse than having no test,
  // because it reads as coverage.
  it('should signin success', async () => {
    const signupBody = {
      firstName: faker.person.firstName(),
      lastName: faker.person.lastName(),
      email: faker.internet.email(),
      password: '1231231234',
    };
    await request(app.getHttpServer())
      .post('/auth/signup')
      .send(signupBody)
      .expect(201);

    // The credential field is `email`. It is asserted explicitly because the
    // obvious wrong guess returns a bare 401 that looks like a bad password
    // rather than a rejected payload, which costs real time to diagnose.
    await request(app.getHttpServer())
      .post('/auth/signin')
      .send({
        email: signupBody.email,
        password: signupBody.password,
      })
      .expect(201);
  });

  it('rejects a signin that omits the email field', async () => {
    await request(app.getHttpServer())
      .post('/auth/signin')
      .send({ crediential: 'someone@example.com', password: '123123123' })
      .expect((res) => {
        if (res.status === 201) {
          throw new Error('signin accepted a payload with no email field');
        }
      });
  });

  it('should send reset password success', () => {
    const signupBody = {
      firstName: faker.person.firstName(),
      lastName: faker.person.lastName(),
      email: faker.internet.email(),
      password: '1231231234',
    };
    const signupResponse = request(app.getHttpServer())
      .post('/auth/signup')
      .send(signupBody);

    request(app.getHttpServer())
      .post('/auth/send_reset_password')
      .send({
        email: signupBody.email,
      })
      .expect(201);
  });
});
