/*
 * The default chart's holding income account was seeded with the American
 * spelling, "Uncategorized Income". Stewardry is UK-only and its labels are
 * British English, so existing companies get the same name new ones are now
 * seeded with.
 *
 * Only the untouched predefined account is renamed: matched by its slug and
 * by the old name, so a company that renamed the account keeps its own name.
 * The slug is an internal identifier and does not change.
 */
const SLUG = 'uncategorized-income';
const OLD_NAME = 'Uncategorized Income';
const NEW_NAME = 'Uncategorised Income';

exports.up = (knex) => {
  return knex('accounts')
    .where({ slug: SLUG, name: OLD_NAME })
    .update({ name: NEW_NAME });
};

exports.down = (knex) => {
  return knex('accounts')
    .where({ slug: SLUG, name: NEW_NAME })
    .update({ name: OLD_NAME });
};
