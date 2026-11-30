/**
 * Deactivating a member becomes a matter for one organisation, held on the
 * membership. `users.active` stays as the account-wide switch, which nothing
 * in the product turns off any more.
 *
 * Until now deactivating turned the whole account off, so an account that is
 * off moves to memberships that are off, all of them, and no one loses or
 * gains access by this. Each organisation can then reactivate its own.
 */
exports.up = async function (knex) {
  await knex.schema.alterTable('user_tenants', (table) => {
    table.boolean('active').notNullable().defaultTo(true);
  });
  await knex.raw(`
    UPDATE USER_TENANTS
    INNER JOIN USERS ON USERS.ID = USER_TENANTS.USER_ID
    SET USER_TENANTS.ACTIVE = 0
    WHERE USERS.ACTIVE = 0
  `);
  await knex.raw(`UPDATE USERS SET ACTIVE = 1 WHERE ACTIVE = 0`);
};

exports.down = async function (knex) {
  await knex.schema.alterTable('user_tenants', (table) => {
    table.dropColumn('active');
  });
};
