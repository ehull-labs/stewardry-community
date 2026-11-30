import { Knex } from 'knex';

export interface DuplicateAccount {
  id: number;
  email: string;
  name: string;
  hasPassword: boolean;
  verified: boolean;
  lastLoginAt: Date | null;
  memberships: { organizationId: string; role: string; active: boolean }[];
  invites: { organizationId: string }[];
  apiKeys: number;
  secondFactors: number;
}

export interface DuplicateGroup {
  email: string;
  accounts: DuplicateAccount[];
  /** Null when more than one account has a password: a person has to choose. */
  suggestedKeepId: number | null;
}

export interface MergeResult {
  keptAccountId: number;
  removedAccountIds: number[];
  organizations: string[];
  secondFactorsRemoved: number;
}

/** Called once per organisation; the connection it returns is destroyed after. */
export type TenantKnexFactory = (organizationId: string) => Knex;

/** System tables that point at an account and move with it to the kept one. */
const ACCOUNT_REFERENCES: [table: string, column: string][] = [
  ['api_keys', 'user_id'],
  ['app_installations', 'installed_by_user_id'],
  ['marketplace_apps', 'created_by_user_id'],
  ['auth_security_events', 'user_id'],
  ['oneclick_demos', 'user_id'],
];

const SECOND_FACTOR_TABLES = ['auth_totp_credentials', 'auth_passkeys'];

const rowsOf = (result: any): any[] =>
  Array.isArray(result[0]) ? result[0] : result;

const countFor = async (knex: Knex, table: string, ids: number[]) => {
  const [{ total }] = await knex(table)
    .whereIn('user_id', ids)
    .count({ total: '*' });
  return Number(total);
};

/**
 * Lists every email held by more than one account, with what a person needs to
 * choose which one stays. Reads only. Grouping on the column itself compares
 * emails exactly as the unique index will.
 */
export async function findDuplicateAccounts(
  knex: Knex,
): Promise<DuplicateGroup[]> {
  const emails = await knex('users')
    .select('email')
    .whereNotNull('email')
    .groupBy('email')
    .havingRaw('COUNT(*) > 1');

  const groups: DuplicateGroup[] = [];

  for (const { email } of emails) {
    const rows = await knex('users').where({ email }).orderBy('id');
    const accounts = await Promise.all(
      rows.map((row) => describeAccount(knex, row)),
    );
    const withPassword = accounts.filter((account) => account.hasPassword);

    groups.push({
      email,
      accounts,
      suggestedKeepId:
        withPassword.length > 1 ? null : (withPassword[0] ?? accounts[0]).id,
    });
  }
  return groups;
}

async function describeAccount(
  knex: Knex,
  row: any,
): Promise<DuplicateAccount> {
  const memberships = await knex('user_tenants')
    .join('tenants', 'tenants.id', 'user_tenants.tenant_id')
    .where('user_tenants.user_id', row.id)
    .select(
      'tenants.organization_id',
      'user_tenants.role',
      'user_tenants.active',
    );

  const invites = await knex('user_invites')
    .join('tenants', 'tenants.id', 'user_invites.tenant_id')
    .where('user_invites.user_id', row.id)
    .select('tenants.organization_id');

  let secondFactors = 0;
  for (const table of SECOND_FACTOR_TABLES) {
    secondFactors += await countFor(knex, table, [row.id]);
  }
  return {
    id: row.id,
    email: row.email,
    name: [row.firstName, row.lastName].filter(Boolean).join(' '),
    hasPassword: !!row.password,
    verified: !!row.verified,
    lastLoginAt: row.lastLoginAt ?? null,
    memberships: memberships.map((membership) => ({
      organizationId: membership.organizationId,
      role: membership.role,
      active: !!membership.active,
    })),
    invites: invites.map((invite) => ({
      organizationId: invite.organizationId,
    })),
    apiKeys: await countFor(knex, 'api_keys', [row.id]),
    secondFactors,
  };
}

/**
 * Folds every other account holding this email into the chosen one.
 *
 * The tenant databases go first and the system database last, in one
 * transaction. Tenant databases can't share that transaction, but until the
 * system step commits both accounts still exist, so a failure part way can be
 * fixed and the same command run again.
 *
 * An account's sign-in methods are not moved: the password, passkeys and
 * authenticator of a removed account stop working, so a merge opens no new way
 * into the kept account.
 */
export async function mergeDuplicateAccounts(
  knex: Knex,
  tenantKnexFor: TenantKnexFactory,
  { email, keep }: { email: string; keep: number },
): Promise<MergeResult> {
  const accounts = await knex('users').where({ email }).orderBy('id');

  if (accounts.length < 2) {
    throw new Error(`${email} has no duplicate accounts to merge.`);
  }
  const kept = accounts.find((account) => account.id === keep);

  if (!kept) {
    throw new Error(
      `Cannot keep account ${keep}: it does not hold ${email}. ` +
        `The accounts are ${accounts.map((a) => a.id).join(', ')}.`,
    );
  }
  if (!kept.password && accounts.some((account) => account.password)) {
    throw new Error(
      `Cannot keep account ${keep}: it has no password and another account ` +
        'for this email does, so the person would lose their way in.',
    );
  }
  const removedIds = accounts.map((a) => a.id).filter((id) => id !== keep);
  const allIds = [keep, ...removedIds];

  const tenants = await tenantsOf(knex, accounts);
  const archived = tenants.filter((tenant) => tenant.archivedAt);

  if (archived.length > 0) {
    throw new Error(
      `Restore these archived organisations first, because their member ` +
        `records can't be updated: ` +
        `${archived.map((t) => t.organizationId).join(', ')}. Nothing was changed.`,
    );
  }
  for (const tenant of tenants.filter((t) => t.initializedAt)) {
    const tenantKnex = tenantKnexFor(tenant.organizationId);
    try {
      await mergeInTenant(tenantKnex, keep, removedIds);
    } finally {
      await tenantKnex.destroy();
    }
  }
  let secondFactorsRemoved = 0;
  for (const table of SECOND_FACTOR_TABLES) {
    secondFactorsRemoved += await countFor(knex, table, removedIds);
  }
  await knex.transaction((trx) =>
    mergeInSystem(trx, keep, removedIds, allIds, kept),
  );
  return {
    keptAccountId: keep,
    removedAccountIds: removedIds,
    organizations: tenants.map((tenant) => tenant.organizationId),
    secondFactorsRemoved,
  };
}

/** Every organisation in which any of the accounts may have left a trace. */
async function tenantsOf(knex: Knex, accounts: any[]) {
  const ids = accounts.map((account) => account.id);
  const memberships = await knex('user_tenants').whereIn('user_id', ids);
  const invites = await knex('user_invites').whereIn('user_id', ids);
  const tenantIds = new Set<number>(
    [
      ...accounts.map((account) => account.tenantId),
      ...memberships.map((membership) => membership.tenantId),
      ...invites.map((invite) => invite.tenantId),
    ].filter(Boolean),
  );
  return knex('tenants').whereIn('id', [...tenantIds]);
}

async function mergeInSystem(
  trx: Knex.Transaction,
  keep: number,
  removedIds: number[],
  allIds: number[],
  kept: any,
): Promise<void> {
  await trx('users').whereIn('id', allIds).forUpdate();

  const removedMemberships = await trx('user_tenants').whereIn(
    'user_id',
    removedIds,
  );
  for (const membership of removedMemberships) {
    const existing = await trx('user_tenants')
      .where({ user_id: keep, tenant_id: membership.tenantId })
      .first();

    if (!existing) {
      await trx('user_tenants')
        .where('id', membership.id)
        .update({ user_id: keep });
      continue;
    }
    // Same person twice in one organisation. Ownership stands, and so does a
    // deactivation: a merge must not undo an organisation's decision.
    await trx('user_tenants')
      .where('id', existing.id)
      .update({
        role: membership.role === 'owner' ? 'owner' : existing.role,
        active: !!existing.active && !!membership.active,
      });
    await trx('user_tenants').where('id', membership.id).delete();
  }
  // An invite to somewhere the person now belongs is spent. Any other stays
  // waiting, on the kept account.
  const joined = await trx('user_tenants')
    .where('user_id', keep)
    .select('tenant_id');
  await trx('user_invites')
    .whereIn('user_id', allIds)
    .whereIn(
      'tenant_id',
      joined.map((row) => row.tenantId),
    )
    .delete();
  await trx('user_invites')
    .whereIn('user_id', removedIds)
    .update({ user_id: keep });

  for (const [table, column] of ACCOUNT_REFERENCES) {
    await trx(table)
      .whereIn(column, removedIds)
      .update({ [column]: keep });
  }
  if (!kept.tenantId) {
    const [{ tenantId }] = joined;
    await trx('users').where('id', keep).update({ tenant_id: tenantId });
  }
  await trx('users').whereIn('id', removedIds).delete();
}

/**
 * Inside an organisation: leaves one member row, on the kept account, and
 * attributes everything the removed accounts did to it. Safe to run twice.
 */
async function mergeInTenant(
  knex: Knex,
  keep: number,
  removedIds: number[],
): Promise<void> {
  const columns = rowsOf(
    await knex.raw(
      `SELECT C.TABLE_NAME AS tbl, C.COLUMN_NAME AS col,
              K.REFERENCED_TABLE_NAME AS ref
         FROM information_schema.COLUMNS C
         LEFT JOIN information_schema.KEY_COLUMN_USAGE K
           ON K.TABLE_SCHEMA = DATABASE()
          AND K.TABLE_NAME = C.TABLE_NAME
          AND K.COLUMN_NAME = C.COLUMN_NAME
          AND K.REFERENCED_TABLE_NAME = 'USERS'
        WHERE C.TABLE_SCHEMA = DATABASE()
          AND C.COLUMN_NAME = 'USER_ID'`,
    ),
  );
  // A USER_ID with a foreign key holds a member row id. All others hold the
  // account id, which is what the application writes there.
  const holdsAccountId = columns.filter((column) => !column.ref);
  const holdsMemberId = columns.filter((column) => column.ref);
  const placeholders = removedIds.map(() => '?').join(', ');

  await knex.transaction(async (trx) => {
    for (const { tbl } of holdsAccountId) {
      await trx.raw(
        `UPDATE \`${tbl}\` SET USER_ID = ? WHERE USER_ID IN (${placeholders})`,
        [keep, ...removedIds],
      );
    }
    const rows = await trx('users')
      .whereIn('system_user_id', [keep, ...removedIds])
      .orderBy('id');

    if (rows.length === 0) {
      return;
    }
    // A row someone accepted is the real one. It carries their name and role.
    const rank = (row: any) => [
      row.inviteAcceptedAt ? 0 : 1,
      row.systemUserId === keep ? 0 : 1,
      row.id,
    ];
    const [survivor, ...others] = [...rows].sort((a, b) => {
      const [x, y] = [rank(a), rank(b)];
      return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
    });
    for (const other of others) {
      for (const { tbl } of holdsMemberId) {
        await trx.raw(`UPDATE \`${tbl}\` SET USER_ID = ? WHERE USER_ID = ?`, [
          survivor.id,
          other.id,
        ]);
      }
    }
    const deactivated = rows.some(
      (row) => row.active === 0 || row.active === false,
    );
    await trx('users')
      .where('id', survivor.id)
      .update({
        system_user_id: keep,
        ...(deactivated ? { active: false } : {}),
      });
    await trx('users')
      .whereIn(
        'id',
        others.map((row) => row.id),
      )
      .delete();
  });
}
