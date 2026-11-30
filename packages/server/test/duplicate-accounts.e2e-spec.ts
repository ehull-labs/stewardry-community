import Knex, { Knex as KnexType } from 'knex';
import { knexSnakeCaseMappers } from 'objection';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/modules/App/App.module';
import {
  findDuplicateAccounts,
  mergeDuplicateAccounts,
} from '../src/modules/CLI/DuplicateAccounts';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

/**
 * Runs against a throwaway system database stopped one migration short of the
 * unique index, because duplicates can't exist once the index does. The tenant
 * databases are real, built ones.
 */
const INDEX_MIGRATION = '20261030180000_add_unique_email_to_users.js';

// A merge reads information_schema, which on MariaDB can take tens of seconds
// once the server holds many databases, and a full suite builds over a
// hundred tenant databases before it gets here: far past Jest's 5s.
jest.setTimeout(300_000);
const scratchDb = `${process.env.SYSTEM_DB_NAME || 'bigcapital_system'}_dupes`;
// A .js system migration, loaded by its file name.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const indexMigration = require(
  `../src/database/system/migrations/${INDEX_MIGRATION}`,
);

let app: INestApplication;
let admin: KnexType;
let system: KnexType;
let orgA: OnboardedOrg;
let orgB: OnboardedOrg;
let tenantA: number;
let tenantB: number;
let nextId = 900_000;

const connect = (database: string) =>
  Knex({
    client: 'mysql2',
    connection: {
      host: process.env.DB_HOST ?? '127.0.0.1',
      port: Number(process.env.DB_PORT ?? 3307),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database,
      charset: 'utf8',
    },
    migrations: {
      directory: 'src/database/system/migrations',
      loadExtensions: ['.js'],
    },
    seeds: { directory: 'src/database/system/seeds' },
    pool: { min: 0, max: 4 },
    ...knexSnakeCaseMappers({ upperCase: true }),
  });

const tenantKnexFor = (organizationId: string) =>
  connect(`bigcapital_tenant_${organizationId}`);

const inTenant = async <T>(
  org: OnboardedOrg,
  work: (knex: KnexType) => Promise<T>,
): Promise<T> => {
  const knex = tenantKnexFor(org.organizationId);
  try {
    return await work(knex);
  } finally {
    await knex.destroy();
  }
};

const addAccount = async (
  email: string,
  fields: Record<string, unknown> = {},
) => {
  const id = nextId++;
  await system('users').insert({
    id,
    email,
    active: true,
    verified: true,
    tenantId: tenantA,
    ...fields,
  });
  return id;
};

const addMembership = (
  userId: number,
  tenantId: number,
  fields: Record<string, unknown> = {},
) =>
  system('user_tenants').insert({
    userId,
    tenantId,
    role: 'member',
    active: true,
    ...fields,
  });

const addMemberRow = (
  org: OnboardedOrg,
  systemUserId: number,
  email: string,
  fields: Record<string, unknown> = {},
) =>
  inTenant(org, async (knex) => {
    const [id] = await knex('users').insert({
      email,
      systemUserId,
      active: true,
      ...fields,
    });
    return id as number;
  });

const memberRows = (org: OnboardedOrg, email: string) =>
  inTenant(org, (knex) => knex('users').where({ email }).orderBy('id'));

const uniqueEmail = () => `dupe-${nextId}-${Date.now()}@example.com`;

const hasUniqueIndex = async () => {
  const [rows] = await system.raw(
    'SHOW INDEX FROM USERS WHERE Column_name = ?',
    ['EMAIL'],
  );
  return (rows as any[]).some((row) => (row.nonUnique ?? row.Non_unique) === 0);
};

beforeAll(async () => {
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  app = moduleFixture.createNestApplication();
  await app.init();
  orgA = await createOnboardedOrg(app);
  orgB = await createOnboardedOrg(app);

  admin = connect(process.env.SYSTEM_DB_NAME || 'bigcapital_system');
  await admin.raw(`DROP DATABASE IF EXISTS \`${scratchDb}\``);
  await admin.raw(
    `CREATE DATABASE \`${scratchDb}\` CHARACTER SET utf8mb3 COLLATE utf8mb3_general_ci`,
  );
  system = connect(scratchDb);
  for (;;) {
    const [, pending] = await system.migrate.list();
    if (pending[0].file === INDEX_MIGRATION) break;
    await system.migrate.up();
  }
  tenantA = 7001;
  tenantB = 7002;
  await system('tenants').insert([
    {
      id: tenantA,
      organizationId: orgA.organizationId,
      initializedAt: new Date(),
    },
    {
      id: tenantB,
      organizationId: orgB.organizationId,
      initializedAt: new Date(),
    },
  ]);
}, 300_000);

afterAll(async () => {
  await system?.destroy();
  await admin?.raw(`DROP DATABASE IF EXISTS \`${scratchDb}\``);
  await admin?.destroy();
  await app?.close();
});

describe('listing duplicates', () => {
  it('finds accounts whose emails differ only by case, and says what each has', async () => {
    const email = uniqueEmail();
    const owner = await addAccount(email, {
      password: 'hash',
      lastLoginAt: new Date(),
    });
    const invited = await addAccount(email.toUpperCase(), {
      tenantId: tenantB,
    });
    await addMembership(owner, tenantA, { role: 'owner' });
    await system('user_invites').insert({
      email,
      token: `tok-${invited}`,
      tenantId: tenantB,
      userId: invited,
    });
    await system('auth_totp_credentials').insert({
      userId: owner,
      secretCiphertext: 'x',
      secretIv: 'x',
      secretTag: 'x',
      createdAt: new Date(),
    });

    const groups = await findDuplicateAccounts(system);

    const group = groups.find((g) => g.accounts.some((a) => a.id === owner));
    expect(group.accounts.map((a) => a.id)).toEqual([owner, invited]);
    expect(group.suggestedKeepId).toBe(owner);
    expect(group.accounts[0]).toMatchObject({
      hasPassword: true,
      memberships: [
        {
          organizationId: orgA.organizationId,
          role: 'owner',
          active: true,
        },
      ],
      invites: [],
      secondFactors: 1,
    });
    expect(group.accounts[1]).toMatchObject({
      hasPassword: false,
      memberships: [],
      invites: [{ organizationId: orgB.organizationId }],
      secondFactors: 0,
    });
  });

  it('suggests no account when more than one has a password', async () => {
    const email = uniqueEmail();
    const one = await addAccount(email, { password: 'a' });
    await addAccount(email, { password: 'b' });

    const groups = await findDuplicateAccounts(system);

    const group = groups.find((g) => g.accounts.some((a) => a.id === one));
    expect(group.suggestedKeepId).toBeNull();
  });

  it('ignores accounts without an email and unique emails', async () => {
    const lonely = await addAccount(uniqueEmail());
    const blank = [await addAccount(null), await addAccount(null)];

    const groups = await findDuplicateAccounts(system);

    const ids = groups.flatMap((g) => g.accounts.map((a) => a.id));
    expect(ids).not.toContain(lonely);
    expect(ids).not.toContain(blank[0]);
  });

  it('changes nothing', async () => {
    const snapshot = () =>
      Promise.all([system('users'), system('user_tenants')]);
    const before = await snapshot();

    await findDuplicateAccounts(system);

    expect(await snapshot()).toEqual(before);
  });
});

describe('the unique index migration', () => {
  it('refuses while duplicates remain, naming them, and changes nothing', async () => {
    const email = uniqueEmail();
    const [one, other] = [await addAccount(email), await addAccount(email)];
    let refusal: Error;

    await indexMigration.up(system).catch((error) => (refusal = error));

    expect(refusal.message).toContain('Nothing was changed');
    expect(refusal.message).toContain(email);
    expect(refusal.message).toContain(`${one},${other}`);
    expect(refusal.message).toContain('users:duplicates');
    expect(await hasUniqueIndex()).toBe(false);
    expect(await system('users').where({ email })).toHaveLength(2);
  });
});

describe('merging duplicates', () => {
  const merge = (email: string, keep: number) =>
    mergeDuplicateAccounts(system, tenantKnexFor, { email, keep });

  it('moves memberships, invites, keys and history onto the kept account', async () => {
    const email = uniqueEmail();
    const keep = await addAccount(email, { password: 'hash' });
    const drop = await addAccount(email, { tenantId: tenantB });
    await addMembership(keep, tenantA, { role: 'owner' });
    await addMembership(drop, tenantB);
    await system('user_invites').insert({
      email,
      token: `tok-${drop}`,
      tenantId: tenantA + 0,
      userId: drop,
    });
    await system('api_keys').insert({
      key: `key-${drop}`,
      userId: drop,
      tenantId: tenantB,
    });
    await addMemberRow(orgB, drop, email);
    const history = await inTenant(orgB, async (knex) => {
      const [id] = await knex('items_categories').insert({
        name: `cat-${drop}`,
        userId: drop,
      });
      return id;
    });

    const result = await merge(email, keep);

    expect(result.removedAccountIds).toEqual([drop]);
    expect(await system('users').where({ email })).toHaveLength(1);
    const memberships = await system('user_tenants').where({ userId: keep });
    expect(memberships.map((m) => m.tenantId).sort()).toEqual([
      tenantA,
      tenantB,
    ]);
    expect(await system('api_keys').where({ key: `key-${drop}` })).toEqual([
      expect.objectContaining({ userId: keep }),
    ]);
    // The account is already a member there, so that invite is spent.
    expect(await system('user_invites').where({ userId: drop })).toEqual([]);
    expect(await memberRows(orgB, email)).toEqual([
      expect.objectContaining({ systemUserId: keep }),
    ]);
    const category = await inTenant(orgB, (knex) =>
      knex('items_categories').where({ id: history }).first(),
    );
    expect(category.userId).toBe(keep);
  });

  it('keeps a pending invite elsewhere waiting, on the kept account', async () => {
    const email = uniqueEmail();
    const keep = await addAccount(email, { password: 'hash' });
    const drop = await addAccount(email, { tenantId: tenantB });
    await addMembership(keep, tenantA);
    await system('user_invites').insert({
      email,
      token: `tok-${drop}`,
      tenantId: tenantB,
      userId: drop,
    });
    await addMemberRow(orgB, drop, email);

    await merge(email, keep);

    expect(await system('user_invites').where({ email })).toEqual([
      expect.objectContaining({ userId: keep, tenantId: tenantB }),
    ]);
    expect(await memberRows(orgB, email)).toEqual([
      expect.objectContaining({ systemUserId: keep }),
    ]);
  });

  it('leaves one member and the stricter state when both were in one organisation', async () => {
    const email = uniqueEmail();
    const keep = await addAccount(email, { password: 'hash' });
    const drop = await addAccount(email);
    await addMembership(keep, tenantA, { active: false });
    await addMembership(drop, tenantA, { role: 'owner' });
    const accepted = new Date('2026-01-01T00:00:00Z');
    const keepRow = await addMemberRow(orgA, keep, email, { active: false });
    const dropRow = await addMemberRow(orgA, drop, email, {
      inviteAcceptedAt: accepted,
    });
    await merge(email, keep);

    const memberships = await system('user_tenants').where({ userId: keep });
    expect(memberships).toEqual([
      expect.objectContaining({ tenantId: tenantA, role: 'owner', active: 0 }),
    ]);
    const rows = await memberRows(orgA, email);
    expect(rows).toEqual([
      expect.objectContaining({
        id: dropRow,
        systemUserId: keep,
        active: 0,
      }),
    ]);
    expect(keepRow).not.toBe(dropRow);
  });

  it('refuses while an involved organisation is archived', async () => {
    const email = uniqueEmail();
    await system('tenants').insert({
      id: 7003,
      organizationId: 'archived-org',
      initializedAt: new Date(),
      archivedAt: new Date(),
    });
    const keep = await addAccount(email, { password: 'hash' });
    const drop = await addAccount(email, { tenantId: 7003 });
    await addMembership(drop, 7003);

    await expect(merge(email, keep)).rejects.toThrow(/archived-org/);

    expect(await system('users').where({ email })).toHaveLength(2);

    // Out of the way of the test that merges everything.
    await system('users').where('id', drop).delete();
  });

  it.each([
    ['an account outside the group', async () => 1],
    ['a passwordless account over one with a password', null],
  ])('refuses to keep %s and changes nothing', async (_, keepFn) => {
    const email = uniqueEmail();
    const withPassword = await addAccount(email, { password: 'hash' });
    const without = await addAccount(email);
    const keep = keepFn ? await keepFn() : without;

    await expect(merge(email, keep)).rejects.toThrow(/keep/i);

    expect(await system('users').where({ email })).toHaveLength(2);
    expect(withPassword).toBeDefined();
  });

  it('refuses an email with one account', async () => {
    const email = uniqueEmail();
    const only = await addAccount(email, { password: 'hash' });

    await expect(merge(email, only)).rejects.toThrow(/duplicate/i);

    expect(await system('users').where({ email })).toHaveLength(1);
  });

  it('leaves the accounts in place when a tenant database fails, and can be run again', async () => {
    const email = uniqueEmail();
    const keep = await addAccount(email, { password: 'hash' });
    const drop = await addAccount(email, { tenantId: tenantB });
    await addMembership(keep, tenantA);
    await addMembership(drop, tenantB);
    await addMemberRow(orgB, drop, email);
    const broken = (organizationId: string) => {
      if (organizationId === orgB.organizationId) {
        throw new Error('tenant database unavailable');
      }
      return tenantKnexFor(organizationId);
    };

    await expect(
      mergeDuplicateAccounts(system, broken, { email, keep }),
    ).rejects.toThrow('tenant database unavailable');

    expect(await system('users').where({ email })).toHaveLength(2);
    expect(await system('user_tenants').where({ userId: drop })).toHaveLength(
      1,
    );

    await merge(email, keep);
    expect(await system('users').where({ email })).toHaveLength(1);
  });

  it('lets the migration through once every duplicate is merged', async () => {
    for (const group of await findDuplicateAccounts(system)) {
      const keep =
        group.suggestedKeepId ?? group.accounts.find((a) => a.hasPassword).id;
      await merge(group.email, keep);
    }
    expect(await findDuplicateAccounts(system)).toEqual([]);

    await indexMigration.up(system);

    expect(await hasUniqueIndex()).toBe(true);
    const email = uniqueEmail();
    await addAccount(email);
    await expect(addAccount(email.toUpperCase())).rejects.toThrow();

    await indexMigration.down(system);
    expect(await hasUniqueIndex()).toBe(false);
  });
});
