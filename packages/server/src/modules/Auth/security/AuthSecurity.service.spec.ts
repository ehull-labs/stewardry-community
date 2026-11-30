import { AuthSecurityService } from './AuthSecurity.service';

/**
 * Just enough of an Objection model to hold rows in memory, so the service's
 * real token and challenge bookkeeping runs without MySQL.
 */
function memoryModel() {
  const rows: any[] = [];
  const matches = (row: any, filters: Array<(row: any) => boolean>) =>
    filters.every((filter) => filter(row));
  const builder = () => {
    const filters: Array<(row: any) => boolean> = [];
    let single = false;
    const query: any = {
      insert(value: any) {
        // As Objection does on MySQL: a multi-row insert is refused. Only
        // PostgreSQL and SQL Server support it, and production is MySQL.
        if (Array.isArray(value)) {
          return Promise.reject(
            new Error('batch insert only works with Postgresql and SQL Server'),
          );
        }
        rows.push({ ...value });
        return Promise.resolve(value);
      },
      delete() {
        const remove = () => {
          for (let i = rows.length - 1; i >= 0; i -= 1) {
            if (matches(rows[i], filters)) rows.splice(i, 1);
          }
          return Promise.resolve();
        };
        const del: any = {
          where(column: any, value?: unknown) {
            query.where(column, value);
            return del;
          },
          then: (resolve: any, reject: any) => remove().then(resolve, reject),
        };
        return del;
      },
      findById(id: any) {
        single = true;
        filters.push((row) => row.id === id);
        return query;
      },
      findOne(where: Record<string, unknown>) {
        single = true;
        return query.where(where);
      },
      where(column: any, value?: unknown) {
        const where =
          typeof column === 'string' ? { [column]: value } : (column ?? {});
        filters.push((row) =>
          Object.entries(where).every(([key, expected]) =>
            expected === null ? row[key] == null : row[key] === expected,
          ),
        );
        return query;
      },
      whereNull(column: string) {
        filters.push((row) => row[column] == null);
        return query;
      },
      whereNotNull(column: string) {
        filters.push((row) => row[column] != null);
        return query;
      },
      orderBy() {
        return query;
      },
      patch(values: any) {
        const matched = rows.filter((row) => matches(row, filters));
        matched.forEach((row) => Object.assign(row, values));
        return Promise.resolve(matched.length);
      },
      then(resolve: any, reject: any) {
        const matched = rows.filter((row) => matches(row, filters));
        return Promise.resolve(single ? matched[0] : matched).then(
          resolve,
          reject,
        );
      },
    };
    return query;
  };
  return { rows, query: builder };
}

describe('AuthSecurityService reauthentication', () => {
  const user = {
    id: 7,
    email: 'owner@example.com',
    checkPassword: async (password: string) => password === 'correct-password',
  };
  let challenges: ReturnType<typeof memoryModel>;
  let service: AuthSecurityService;

  beforeEach(() => {
    challenges = memoryModel();
    service = new AuthSecurityService(
      { get: () => undefined } as any,
      memoryModel() as any,
      memoryModel() as any,
      memoryModel() as any,
      challenges as any,
      memoryModel() as any,
      memoryModel() as any,
    );
  });

  afterEach(() => jest.useRealTimers());

  it('accepts the token it has just issued for adding a passkey', async () => {
    const { token } = await service.reauthenticate(user, 'correct-password');

    await expect(
      service.registrationOptions(user, token),
    ).resolves.toMatchObject({ challengeId: expect.any(String) });
  });

  it('keeps the raw token out of storage', async () => {
    const { token } = await service.reauthenticate(user, 'correct-password');

    expect(JSON.stringify(challenges.rows)).not.toContain(token);
  });

  it('rejects a token issued to someone else', async () => {
    const { token } = await service.reauthenticate(user, 'correct-password');

    await expect(
      service.assertReauth({ ...user, id: user.id + 1 }, token),
    ).rejects.toThrow('Confirm your password or authenticator code again.');
  });

  it('rejects a token once its five minutes are up', async () => {
    jest.useFakeTimers({ now: Date.UTC(2026, 9, 6, 12, 0, 0) });
    const { token } = await service.reauthenticate(user, 'correct-password');

    jest.setSystemTime(Date.UTC(2026, 9, 6, 12, 5, 1));

    await expect(service.assertReauth(user, token)).rejects.toThrow(
      'Confirm your password or authenticator code again.',
    );
  });
});

describe('AuthSecurityService recovery codes', () => {
  const user = {
    id: 7,
    email: 'owner@example.com',
    checkPassword: async (password: string) => password === 'correct-password',
  };

  it('stores a fresh set of eight, on MySQL as well', async () => {
    // Every set was written as one multi-row insert, which MySQL refuses:
    // turning on two-factor left the account with no recovery codes at all.
    const totps = memoryModel();
    totps.rows.push({ userId: 7, enabledAt: new Date() });
    const recoveryCodes = memoryModel();
    recoveryCodes.rows.push({ userId: 7, codeHash: 'old' });
    const service = new AuthSecurityService(
      { get: () => undefined } as any,
      memoryModel() as any,
      totps as any,
      recoveryCodes as any,
      memoryModel() as any,
      memoryModel() as any,
      memoryModel() as any,
    );
    const { token } = await service.reauthenticate(user, 'correct-password');

    const { recoveryCodes: codes } = await service.regenerateRecoveryCodes(
      user,
      token,
      {},
    );

    expect(codes).toHaveLength(8);
    expect(new Set(codes).size).toBe(8);
    expect(recoveryCodes.rows).toHaveLength(8);
    expect(recoveryCodes.rows.every((row) => row.userId === 7)).toBe(true);
    expect(recoveryCodes.rows.map((row) => row.codeHash)).not.toContain('old');
  });
});
