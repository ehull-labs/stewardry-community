/**
 * One account per email, enforced by the database. MySQL and MariaDB compare
 * through the column's collation, so an index on a `_ci` column is
 * case-insensitive.
 *
 * Accounts are never merged here, because that needs a person to choose which
 * one stays. When duplicates exist this stops before changing anything and
 * names them: see `users:duplicates` and `users:merge-duplicate`.
 */
const firstRows = (result) => (Array.isArray(result[0]) ? result[0] : result);

const field = (row, name) => row[name] ?? row[name.toUpperCase()];

const assertCaseInsensitive = async (knex) => {
  const rows = firstRows(
    await knex.raw(
      `SELECT COLLATION_NAME AS collation_name
         FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'USERS'
          AND COLUMN_NAME = 'EMAIL'`,
    ),
  );
  const collation =
    field(rows[0] ?? {}, 'collationName') ??
    field(rows[0] ?? {}, 'collation_name');

  if (!/_ci$/.test(collation ?? '')) {
    throw new Error(
      `USERS.EMAIL uses the collation ${collation}, so a unique index on it ` +
        'would not be case-insensitive. Nothing was changed.',
    );
  }
};

const assertNoDuplicates = async (knex) => {
  const rows = firstRows(
    await knex.raw(
      `SELECT MIN(EMAIL) AS email, COUNT(*) AS accounts,
              GROUP_CONCAT(ID ORDER BY ID) AS ids
         FROM USERS
        WHERE EMAIL IS NOT NULL
        GROUP BY EMAIL
       HAVING COUNT(*) > 1`,
    ),
  );
  if (rows.length === 0) {
    return;
  }
  const list = rows
    .map(
      (row) =>
        `  ${field(row, 'email')}: ${field(row, 'accounts')} accounts ` +
        `(ids ${field(row, 'ids')})`,
    )
    .join('\n');

  throw new Error(
    `Cannot make USERS.EMAIL unique: ${rows.length} email(s) have more than ` +
      `one account. Nothing was changed.\n${list}\n` +
      'Run `users:duplicates` to review them and `users:merge-duplicate` to ' +
      'merge each one, then migrate again.',
  );
};

exports.up = async function (knex) {
  await assertCaseInsensitive(knex);
  await assertNoDuplicates(knex);

  // One statement, so it applies whole or not at all.
  await knex.raw(`
    ALTER TABLE USERS
      DROP INDEX USERS_EMAIL_INDEX,
      ADD UNIQUE INDEX USERS_EMAIL_UNIQUE (EMAIL)
  `);
};

exports.down = async function (knex) {
  await knex.raw(`
    ALTER TABLE USERS
      DROP INDEX USERS_EMAIL_UNIQUE,
      ADD INDEX USERS_EMAIL_INDEX (EMAIL)
  `);
};
