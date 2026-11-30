import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { INestApplication } from '@nestjs/common';

/**
 * A freshly signed-up user with a built organisation of its own.
 *
 * `init-app-test.ts` builds one per spec file. Build another whenever a test
 * changes organisation-wide state (plans, limits, members, archiving), so it
 * can't collide with the rest of the spec file.
 */
export interface OnboardedOrg {
  organizationId: string;
  tenantId: number;
  userId: number;
  email: string;
  password: string;
  accessToken: string;
  /** `Bearer <accessToken>`, ready for `.set('Authorization', …)`. */
  authorization: string;
}

export interface CreateOnboardedOrgOptions {
  /** Extra sign-up fields, e.g. `{ referralCode }`. */
  signup?: Record<string, unknown>;
  /** Overrides of the organisation build body. */
  build?: Record<string, unknown>;
  /** Skip the build, leaving a signed-up organisation without a database. */
  skipBuild?: boolean;
  /** How long to wait for the build job. Defaults to four minutes. */
  buildTimeoutMs?: number;
}

/**
 * The organisation build body: a GB limited company unless overridden. Only a
 * GB organisation takes a business type, so a build moved elsewhere drops it
 * unless it sets one explicitly.
 * @param {Record<string, unknown>} overrides
 * @returns {Record<string, unknown>}
 */
export function buildBody(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  const location = overrides.location ?? 'GB';
  return {
    name: faker.company.name(),
    baseCurrency: 'GBP',
    location,
    language: 'en',
    fiscalYear: 'april',
    timezone: 'Europe/London',
    ...(location === 'GB' ? { businessType: 'limited_company' } : {}),
    ...overrides,
  };
}

/**
 * Signs up a new user, signs in, builds their organisation as a GB limited company and
 * waits for the build job to finish.
 * @param {INestApplication} app - The initialised test application.
 * @param {CreateOnboardedOrgOptions} options
 * @returns {Promise<OnboardedOrg>}
 */
export async function createOnboardedOrg(
  app: INestApplication,
  options: CreateOnboardedOrgOptions = {},
): Promise<OnboardedOrg> {
  const server = app.getHttpServer();
  const email = faker.internet.email().toLowerCase();
  const password = faker.internet.password({ length: 16 });

  const signup = await request(server)
    .post('/auth/signup')
    .send({
      firstName: faker.person.firstName(),
      lastName: faker.person.lastName(),
      email,
      password,
      ...(options.signup ?? {}),
    });
  if (signup.status >= 300) {
    throw new Error(
      `Sign-up failed (${signup.status}): ${JSON.stringify(signup.body)}`,
    );
  }
  const signin = await request(server)
    .post('/auth/signin')
    .send({ email, password });
  if (signin.status >= 300) {
    throw new Error(
      `Sign-in failed (${signin.status}): ${JSON.stringify(signin.body)}`,
    );
  }
  const org: OnboardedOrg = {
    organizationId: signup.body.organization_id,
    tenantId: signup.body.tenant_id,
    userId: signup.body.user_id,
    email,
    password,
    accessToken: signin.body.access_token,
    authorization: `Bearer ${signin.body.access_token}`,
  };
  if (options.skipBuild) {
    return org;
  }
  const build = await request(server)
    .post('/organization/build')
    .set('Authorization', org.authorization)
    .set('organization-id', org.organizationId)
    .send(buildBody(options.build));
  const jobId = build.body?.data?.job_id;
  if (build.status >= 300 || !jobId) {
    throw new Error(
      `Organisation build failed (${build.status}): ${JSON.stringify(build.body)}`,
    );
  }
  await waitForOrganizationBuild(app, org, String(jobId), {
    timeoutMs: options.buildTimeoutMs,
  });
  return org;
}

/**
 * Polls the build job until it completes, failing on a failed job or timeout.
 * `path` is `/workspaces/build` for a workspace created through `/workspaces`.
 */
export async function waitForOrganizationBuild(
  app: INestApplication,
  org: Pick<OnboardedOrg, 'organizationId' | 'authorization'>,
  jobId: string,
  {
    timeoutMs = 240_000,
    intervalMs = 1_000,
    path = '/organization/build',
  }: { timeoutMs?: number; intervalMs?: number; path?: string } = {},
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let last: any;

  while (Date.now() < deadline) {
    const res = await request(app.getHttpServer())
      .get(`${path}/${jobId}`)
      .set('Authorization', org.authorization)
      .set('organization-id', org.organizationId);
    last = res.body;

    if (last?.is_failed) {
      throw new Error(`Organisation build job ${jobId} failed.`);
    }
    if (last?.is_completed) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error(
    `Organisation build job ${jobId} did not complete within ${timeoutMs}ms (last: ${JSON.stringify(last)}).`,
  );
}
