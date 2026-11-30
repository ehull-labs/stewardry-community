import request = require('supertest');
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as zlib from 'zlib';
import { spawnSync } from 'child_process';
import { knex, Knex } from 'knex';
import { knexSnakeCaseMappers } from 'objection';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ORGANIZATION_ARCHIVE_STORE } from '../src/modules/OrganizationArchive/OrganizationArchive.constants';
import { FilesystemArchiveStore } from '../src/modules/OrganizationArchive/store/FilesystemArchiveStore';
import { OrganizationArchiveStore } from '../src/modules/OrganizationArchive/store/OrganizationArchiveStore';
import { createOnboardedOrg, OnboardedOrg } from './_utils/org';

const TOKEN = `billing-${crypto.randomBytes(16).toString('hex')}`;
const ARCHIVE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'org-archive-e2e-'));

/** The real filesystem store, with the faults a test asks for. */
class FaultyStore implements OrganizationArchiveStore {
  private readonly real = new FilesystemArchiveStore(ARCHIVE_DIR);

  /** Runs before an upload; throwing fails it. */
  beforePut: (() => Promise<void>) | null = null;
  /** Rewrites the stored bytes after a "successful" upload. */
  afterPut: ((bytes: Buffer) => Buffer) | null = null;
  /** Claims success, storing nothing. */
  losePuts = false;
  failDownloads = false;

  reset() {
    this.beforePut = null;
    this.afterPut = null;
    this.losePuts = false;
    this.failDownloads = false;
  }

  async put(key: string, filePath: string) {
    await this.beforePut?.();
    if (this.losePuts) return;

    await this.real.put(key, filePath);
    if (this.afterPut) {
      const stored = path.join(ARCHIVE_DIR, key);
      fs.writeFileSync(stored, this.afterPut(fs.readFileSync(stored)));
    }
  }

  async download(key: string, filePath: string) {
    if (this.failDownloads) throw new Error('storage is down');
    await this.real.download(key, filePath);
  }

  async delete(key: string) {
    await this.real.delete(key);
  }
}

const store = new FaultyStore();
let app: INestApplication;
let org: OnboardedOrg;
let systemDb: Knex;
let itemId: number;
let probeBefore: unknown;

const storedDumps = (dir = ARCHIVE_DIR): string[] =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory()
        ? storedDumps(path.join(dir, entry.name))
        : [path.relative(ARCHIVE_DIR, path.join(dir, entry.name))],
    )
    .sort();

const databaseName = () => `bigcapital_tenant_${org.organizationId}`;

const databaseExists = async () => {
  const [rows] = await systemDb.raw(
    'SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME = ?',
    [databaseName()],
  );
  return rows.length > 0;
};

const tenantRow = async () =>
  (await systemDb('tenants').where('organization_id', org.organizationId))[0];

const archive = () =>
  request(app.getHttpServer())
    .post(`/billing-service/organizations/${org.organizationId}/archive`)
    .set('Authorization', `Bearer ${TOKEN}`);

const signIn = () =>
  request(app.getHttpServer())
    .post('/auth/signin')
    .send({ email: org.email, password: org.password });

const getItem = (authorization = org.authorization) =>
  request(app.getHttpServer())
    .get(`/items/${itemId}`)
    .set('Authorization', authorization)
    .set('organization-id', org.organizationId);

const openTenantDb = () => {
  const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD } = process.env;

  return knex({
    client: 'mysql',
    connection: {
      host: DB_HOST,
      port: Number(DB_PORT),
      user: DB_USER,
      password: DB_PASSWORD,
      database: databaseName(),
      charset: 'utf8mb4',
      dateStrings: true,
      supportBigNumbers: true,
      bigNumberStrings: true,
      timezone: 'Z',
    },
    pool: { min: 0, max: 2 },
  });
};

/** Everything in the probe tables, as the database itself shows it. */
const readProbe = async () => {
  const instance = openTenantDb();
  try {
    await instance.raw(`SET time_zone = '+00:00'`);
    const [values] = await instance.raw(
      `SELECT *, HEX(bin_value) AS bin_hex, HEX(blob_value) AS blob_hex,
              HEX(bit_value) AS bit_hex, HEX(text_value) AS text_hex,
              HEX(emoji) AS emoji_hex
         FROM archive_probe ORDER BY id`,
    );
    const [noKey] = await instance.raw(
      'SELECT * FROM archive_probe_no_key ORDER BY value',
    );
    const [children] = await instance.raw(
      'SELECT * FROM archive_probe_child ORDER BY id',
    );
    const ddl = [];
    for (const table of [
      'archive_probe',
      'archive_probe_no_key',
      'archive_probe_child',
    ]) {
      const [[created]] = await instance.raw(`SHOW CREATE TABLE ${table}`);
      ddl.push(created['Create Table']);
    }
    return { values, noKey, children, ddl };
  } finally {
    await instance.destroy();
  }
};

/** Awkward values a careless dump loses, added straight to the database. */
const createProbe = async () => {
  const instance = openTenantDb();
  try {
    await instance.raw(`SET time_zone = '+00:00'`);
    await instance.raw(`SET sql_mode = 'NO_AUTO_VALUE_ON_ZERO'`);
    await instance.raw(`
      CREATE TABLE archive_probe (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        big_value BIGINT UNSIGNED,
        money DECIMAL(65,30),
        float_value FLOAT,
        double_value DOUBLE,
        datetime_value DATETIME(6),
        timestamp_value TIMESTAMP(6) NULL,
        date_value DATE,
        time_value TIME(3),
        year_value YEAR,
        text_value TEXT,
        emoji VARCHAR(50) CHARACTER SET utf8mb4,
        bin_value VARBINARY(16),
        blob_value BLOB,
        bit_value BIT(8),
        enum_value ENUM('a', 'b'),
        json_value JSON,
        doubled INT GENERATED ALWAYS AS (id * 2) VIRTUAL
      ) DEFAULT CHARSET=utf8`);
    await instance.raw(`
      INSERT INTO archive_probe
        (id, big_value, money, float_value, double_value, datetime_value,
         timestamp_value, date_value, time_value, year_value, text_value,
         emoji, bin_value, blob_value, bit_value, enum_value, json_value)
      VALUES
        (0, 18446744073709551615,
         12345678901234567890123456789012345.123456789012345678901234567891,
         0.1, 0.1, '2026-03-29 01:30:00.123456', '2026-10-25 01:30:00.654321',
         '0000-00-00', '-11:59:59.123', 2026,
         'quote '' back\\\\slash\nnew\rline  sep\t?',
         '😀 four bytes', x'00FF0A0D5C', x'00010203', b'10100101', 'b',
         '{"a":[1,2,{"b":null}]}'),
        (5, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '', '',
         x'', x'', NULL, NULL, NULL),
        (9, 0, 0, 0, 0, '0000-00-00 00:00:00', NULL, '1000-01-01', '00:00:00',
         0, 'NULL', 'null', NULL, NULL, b'0', 'a', '[]')`);
    // Ids handed out and since deleted must not be handed out again.
    await instance.raw('DELETE FROM archive_probe WHERE id = 9');

    await instance.raw(
      'CREATE TABLE archive_probe_no_key (value VARCHAR(10)) ENGINE=InnoDB',
    );
    await instance.raw(
      `INSERT INTO archive_probe_no_key VALUES ('same'), ('same'), ('other')`,
    );
    // Named so that it sorts before the table it refers to.
    await instance.raw(`
      CREATE TABLE archive_probe_child (
        id INT PRIMARY KEY,
        parent_id INT UNSIGNED,
        FOREIGN KEY (parent_id) REFERENCES archive_probe (id)
      )`);
    await instance.raw('INSERT INTO archive_probe_child VALUES (1, 5)');
  } finally {
    await instance.destroy();
  }
};

const expectUntouched = async () => {
  expect(await databaseExists()).toBe(true);
  const tenant = await tenantRow();

  expect(tenant.archivedAt).toBeNull();
  expect(tenant.archivingAt).toBeNull();
  expect(tenant.archiveKey).toBeNull();
  expect(storedDumps()).toEqual([]);
  expect((await getItem()).status).toBe(200);
  expect(await readProbe()).toEqual(probeBefore);
};

beforeAll(async () => {
  process.env.BILLING_SERVICE_TOKEN = TOKEN;
  process.env.ORGANIZATION_ARCHIVE_DIR = ARCHIVE_DIR;

  // Imported only now: config is read when the module is created.
  const { AppModule } = await import('../src/modules/App/App.module');
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(ORGANIZATION_ARCHIVE_STORE)
    .useValue(store)
    .compile();
  app = moduleFixture.createNestApplication();
  // A port of its own: supertest's throwaway ones get reused while other
  // suites run alongside, and a request can land on the wrong server.
  await app.listen(0, '127.0.0.1');

  org = await createOnboardedOrg(app);
  systemDb = knex({
    client: 'mysql',
    connection: {
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.SYSTEM_DB_NAME || process.env.DB_NAME,
    },
    pool: { min: 0, max: 2 },
    ...knexSnakeCaseMappers({ upperCase: true }),
  });
  const item = await request(app.getHttpServer())
    .post('/items')
    .set('Authorization', org.authorization)
    .set('organization-id', org.organizationId)
    .send({ name: 'Kept through the archive', type: 'service' })
    .expect(201);
  itemId = item.body.id;

  await createProbe();
  probeBefore = await readProbe();
}, 600_000);

afterAll(async () => {
  await systemDb?.destroy();
  await app?.close();
  fs.rmSync(ARCHIVE_DIR, { recursive: true, force: true });
}, 200_000);

afterEach(() => {
  store.reset();
  jest.restoreAllMocks();
});

describe('who can archive', () => {
  it('refuses a wrong token', async () => {
    await request(app.getHttpServer())
      .post(`/billing-service/organizations/${org.organizationId}/archive`)
      .set('Authorization', 'Bearer not-the-token')
      .expect(401);
    await expectUntouched();
  });

  it('refuses a signed-in user, even the owner', async () => {
    await request(app.getHttpServer())
      .post(`/billing-service/organizations/${org.organizationId}/archive`)
      .set('Authorization', org.authorization)
      .set('organization-id', org.organizationId)
      .expect(401);
    await expectUntouched();
  });

  it('answers 404 for an organisation that does not exist', async () => {
    await request(app.getHttpServer())
      .post('/billing-service/organizations/no-such-org/archive')
      .set('Authorization', `Bearer ${TOKEN}`)
      .expect(404);
  });
});

describe('when archiving fails, the organisation is untouched', () => {
  it('after a refused upload', async () => {
    store.beforePut = async () => {
      throw new Error('storage is down');
    };
    const res = await archive();

    expect(res.status).toBe(500);
    expect(res.body.errors[0].type).toBe('ORGANIZATION_ARCHIVE_FAILED');
    await expectUntouched();
  });

  it('after an upload that claims success and stores nothing', async () => {
    store.losePuts = true;

    expect((await archive()).status).toBe(500);
    await expectUntouched();
  });

  it('after an upload cut short', async () => {
    store.afterPut = (bytes) => bytes.subarray(0, bytes.length / 2);

    expect((await archive()).status).toBe(500);
    await expectUntouched();
  });

  it('after an upload stored empty', async () => {
    store.afterPut = () => Buffer.alloc(0);

    expect((await archive()).status).toBe(500);
    await expectUntouched();
  });

  it('after a single byte changes in storage', async () => {
    store.afterPut = (bytes) => {
      const changed = Buffer.from(bytes);
      changed[Math.floor(changed.length / 2)] ^= 0xff;
      return changed;
    };

    expect((await archive()).status).toBe(500);
    await expectUntouched();
  });

  it('after a well-formed dump that lost a row', async () => {
    store.afterPut = (bytes) => {
      const lines = zlib.gunzipSync(bytes).toString('utf8').split('\n');
      const row = lines.findIndex((line) => line.startsWith('['));
      lines.splice(row, 1);
      return zlib.gzipSync(lines.join('\n'));
    };

    expect((await archive()).status).toBe(500);
    await expectUntouched();
  });

  it('after the stored dump cannot be read back', async () => {
    store.failDownloads = true;

    expect((await archive()).status).toBe(500);
    await expectUntouched();
  });

  it('keeps everyone out while it runs, and lets them back in', async () => {
    let release: () => void;
    let uploading: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const started = new Promise<void>((resolve) => (uploading = resolve));

    store.beforePut = async () => {
      uploading();
      await gate;
      throw new Error('storage is down');
    };
    const running = archive().then((res) => res);
    await started;

    // Requests are refused while the dump is on its way to storage.
    const during = await getItem();
    expect(during.status).toBe(401);
    expect(during.body.errors[0].type).toBe('ORGANIZATION_ARCHIVED');

    // A second archive doesn't start alongside the first.
    const second = await archive();
    expect(second.status).toBe(409);
    expect(second.body.errors[0].type).toBe('ORGANIZATION_ARCHIVE_BUSY');

    // Nothing can reach the tables behind the application's back either.
    const instance = openTenantDb();
    try {
      await instance.raw('SET SESSION lock_wait_timeout = 1');
      await expect(
        instance.raw(`INSERT INTO archive_probe_no_key VALUES ('late')`),
      ).rejects.toThrow(/lock wait timeout/i);
    } finally {
      await instance.destroy();
    }
    release();
    expect((await running).status).toBe(500);
    await expectUntouched();
  });
});

describe('an organisation that was never built', () => {
  it('has nothing to archive, and says so', async () => {
    const unbuilt = await createOnboardedOrg(app, { skipBuild: true });
    const res = await request(app.getHttpServer())
      .post(`/billing-service/organizations/${unbuilt.organizationId}/archive`)
      .set('Authorization', `Bearer ${TOKEN}`);

    expect(res.status).toBe(409);
    expect(res.body.errors[0].type).toBe('ORGANIZATION_NOT_BUILT');
  });
});

describe('archiving and restoring', () => {
  it('dumps, drops and marks the organisation archived', async () => {
    const res = await archive();

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('archived');
    expect(await databaseExists()).toBe(false);

    const tenant = await tenantRow();
    expect(tenant.archivedAt).not.toBeNull();
    expect(tenant.archivingAt).toBeNull();
    expect(tenant.archiveKey).toEqual(expect.any(String));
    expect(storedDumps()).toHaveLength(1);
  });

  it('does nothing the second time, and says why', async () => {
    const dumps = storedDumps();
    const res = await archive();

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('already_archived');
    expect(res.body.message).toMatch(/already archived/i);
    expect(storedDumps()).toEqual(dumps);
  });

  it('refuses a session still open on an archived organisation', async () => {
    const res = await getItem();

    expect(res.status).toBe(401);
    expect(res.body.errors[0].type).toBe('ORGANIZATION_ARCHIVED');
    expect(await databaseExists()).toBe(false);
  });

  it('stays archived when the dump cannot be fetched at sign-in', async () => {
    store.failDownloads = true;
    const res = await signIn();

    expect(res.status).toBe(503);
    expect(res.body.errors[0].type).toBe('ORGANIZATION_RESTORE_FAILED');
    expect((await tenantRow()).archivedAt).not.toBeNull();
    expect(await databaseExists()).toBe(false);
    expect(storedDumps()).toHaveLength(1);
  });

  it('stays archived when the stored dump has been damaged', async () => {
    const [name] = storedDumps();
    const stored = path.join(ARCHIVE_DIR, name);
    const good = fs.readFileSync(stored);
    const damaged = Buffer.from(good);
    damaged[Math.floor(damaged.length / 2)] ^= 0xff;
    fs.writeFileSync(stored, damaged);

    try {
      expect((await signIn()).status).toBe(503);
      expect((await tenantRow()).archivedAt).not.toBeNull();
      expect(await databaseExists()).toBe(false);
    } finally {
      fs.writeFileSync(stored, good);
    }
  });

  it('removes a half-restored database and keeps the dump', async () => {
    const { TenantDBManager } = await import(
      '../src/modules/TenantDBManager/TenantDBManager'
    );
    jest
      .spyOn(app.get(TenantDBManager, { strict: false }), 'migrate')
      .mockRejectedValueOnce(new Error('migration failed'));

    expect((await signIn()).status).toBe(503);
    expect((await tenantRow()).archivedAt).not.toBeNull();
    expect(await databaseExists()).toBe(false);
    expect(storedDumps()).toHaveLength(1);
  });

  it('restores everything at sign-in, however many sign in at once', async () => {
    const [first, second] = await Promise.all([signIn(), signIn()]);

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    const item = await getItem(`Bearer ${first.body.access_token}`);
    expect(item.status).toBe(200);
    expect(item.body.name).toBe('Kept through the archive');

    expect(await readProbe()).toEqual(probeBefore);
    await expectUntouched();
  });

  it('keeps counting ids from where they were', async () => {
    const instance = openTenantDb();
    try {
      await instance.raw(`
        INSERT INTO archive_probe (text_value) VALUES ('after the restore')`);
      const [[{ id }]] = await instance.raw(
        'SELECT MAX(id) AS id FROM archive_probe',
      );

      expect(Number(id)).toBe(10);
      await instance.raw('DELETE FROM archive_probe WHERE id = 10');
    } finally {
      await instance.destroy();
    }
    probeBefore = await readProbe();
  });
});

describe('switching to an archived organisation', () => {
  it('restores it', async () => {
    expect((await archive()).status).toBe(200);

    await request(app.getHttpServer())
      .put('/workspaces/default')
      .set('Authorization', org.authorization)
      .send({ organizationId: org.organizationId })
      .expect(200);

    await expectUntouched();
  });
});

describe('when the drop itself fails', () => {
  it('stays archived, and a sign-in brings it back from the dump', async () => {
    const { TenantDBManager } = await import(
      '../src/modules/TenantDBManager/TenantDBManager'
    );
    jest
      .spyOn(app.get(TenantDBManager, { strict: false }), 'dropDatabase')
      .mockRejectedValueOnce(new Error('drop failed'));

    expect((await archive()).status).toBe(500);
    expect((await tenantRow()).archivedAt).not.toBeNull();
    expect(await databaseExists()).toBe(true);
    expect((await getItem()).status).toBe(401);

    expect((await signIn()).status).toBe(201);
    expect((await getItem()).status).toBe(200);
    expect((await tenantRow()).archivedAt).toBeNull();
    expect(storedDumps()).toEqual([]);
  });
});

describe('a crash part-way through archiving', () => {
  it('is cleared at the next sign-in, with nothing lost', async () => {
    await systemDb('tenants')
      .where('organization_id', org.organizationId)
      .update({ archivingAt: new Date() });

    expect((await getItem()).status).toBe(401);
    expect((await signIn()).status).toBe(201);
    await expectUntouched();
  });
});

describe('a write queued behind the freeze', () => {
  it('is refused, rather than committed to a database about to go', async () => {
    const writer = openTenantDb();
    let outcome: Promise<string>;

    store.beforePut = async () => {
      outcome = writer
        .raw(`INSERT INTO archive_probe_no_key VALUES ('queued')`)
        .then(
          () => 'committed',
          () => 'refused',
        );
      for (;;) {
        const [rows] = await systemDb.raw(
          `SELECT COUNT(*) AS waiting FROM information_schema.PROCESSLIST
            WHERE DB = ? AND INFO LIKE 'INSERT INTO archive_probe_no_key%'`,
          [databaseName()],
        );
        if (Number(rows[0].waiting) > 0) break;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    };
    try {
      expect((await archive()).status).toBe(200);
      expect(await outcome).toBe('refused');
    } finally {
      await writer.destroy();
    }
    expect((await signIn()).status).toBe(201);
    await expectUntouched();
  });
});

describe('the operator commands', () => {
  const cli = (...args: string[]) =>
    spawnSync('pnpm', ['cli', ...args], {
      cwd: path.resolve(__dirname, '..'),
      env: process.env,
      encoding: 'utf8',
    });

  it('archive, and restore, and say when there is nothing to do', async () => {
    const restoreLive = cli(
      'organizations:restore',
      '--org',
      org.organizationId,
    );
    expect(restoreLive.status).toBe(0);
    expect(restoreLive.stdout).toMatch(/not archived/i);

    const archived = cli('organizations:archive', '--org', org.organizationId);
    expect(archived.status).toBe(0);
    expect(archived.stdout).toMatch(/archived/i);
    expect(await databaseExists()).toBe(false);

    const restored = cli('organizations:restore', '--org', org.organizationId);
    expect(restored.status).toBe(0);
    await expectUntouched();
  }, 900_000);

  it('fail with a non-zero exit for an unknown organisation', () => {
    const result = cli('organizations:archive', '--org', 'no-such-org');
    expect(result.status).not.toBe(0);
  }, 200_000);
});
