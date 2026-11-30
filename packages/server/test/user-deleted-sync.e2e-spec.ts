import * as request from 'supertest';
import { faker } from '@faker-js/faker';
import { app } from './init-app-test';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';
import { AccountMembershipService } from '../src/modules/UsersModule/commands/AccountMembership.service';
import { UserInvite } from '../src/modules/UsersModule/models/InviteUser.model';
import { UserTenant } from '../src/modules/System/models/UserTenant.model';

jest.setTimeout(180_000);
jest.retryTimes(0);

let org: OnboardedOrg;

const authed = (req: request.Test) =>
  req
    .set('organization-id', org.organizationId)
    .set('Authorization', org.authorization);

/** Waits for the subscriber, which the delete does not wait for. */
const settled = async (check: () => Promise<boolean>) => {
  for (let tries = 0; tries < 50 && !(await check()); tries += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
};

const joinedMember = async () => {
  const email = faker.internet.email().toLowerCase();
  await authed(request(app.getHttpServer()).patch('/invite'))
    .send({ email, roleId: 2 })
    .expect(200);

  const invites = app.get<typeof UserInvite>(UserInvite.name, {
    strict: false,
  });
  const { token, userId } = await invites.query().findOne({ email });

  await request(app.getHttpServer())
    .post(`/invite/accept/${token}`)
    .send({ firstName: 'Ada', lastName: 'Byron', password: 'p4ssw0rd-long' })
    .expect(201);

  const users = await authed(request(app.getHttpServer()).get('/users')).expect(
    200,
  );
  const list = users.body.data ?? users.body.users ?? users.body;
  return { id: list.find((u) => u.email === email).id, userId };
};

beforeAll(async () => {
  org = await createOnboardedOrg(app);
});

describe('Deleting a member', () => {
  const memberships = () =>
    app.get<typeof UserTenant>(UserTenant.name, { strict: false });

  it('removes the membership', async () => {
    const { id, userId } = await joinedMember();

    await authed(request(app.getHttpServer()).delete(`/users/${id}`)).expect(
      200,
    );
    await settled(
      async () => !(await memberships().query().findOne({ userId })),
    );
    expect(await memberships().query().findOne({ userId })).toBeUndefined();
  });

  it('removes nothing from the system database when a step fails', async () => {
    const { id, userId } = await joinedMember();
    const failing = jest
      .spyOn(
        app.get(AccountMembershipService, { strict: false }),
        'isAccountOnlyHere',
      )
      .mockRejectedValueOnce(new Error('the database went away'));

    await authed(request(app.getHttpServer()).delete(`/users/${id}`));
    await settled(async () => failing.mock.calls.length > 0);
    await new Promise((resolve) => setTimeout(resolve, 500));

    expect(await memberships().query().findOne({ userId })).toBeDefined();
    failing.mockRestore();
  });
});
