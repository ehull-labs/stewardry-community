import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AppModule } from '../src/modules/App/App.module';
import { createOnboardedOrg } from './_utils/org';

let app: INestApplication;

let orgainzationId = '';
let authenticationToken = '';
let AuthorizationHeader = '';
let authenticatedUserId: number | undefined;

beforeAll(async () => {
  const moduleFixture: TestingModule = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  app = moduleFixture.createNestApplication();
  await app.init();

  // Every spec file gets a freshly signed-up user with a built organisation of
  // its own, so the suite needs no pre-seeded user or organisation.
  const org = await createOnboardedOrg(app);

  authenticationToken = org.accessToken;
  AuthorizationHeader = org.authorization;
  orgainzationId = org.organizationId;
  authenticatedUserId = org.userId;
  // The organisation build is a queued job: allow it longer than Jest's
  // default five-second hook timeout.
}, 300_000);

afterAll(async () => {
  await app.close();
});
jest.retryTimes(3, { logErrorsBeforeRetry: true });

export {
  app,
  orgainzationId,
  authenticationToken,
  AuthorizationHeader,
  authenticatedUserId,
};
