/*
 * Two changes to what roles store.
 *
 * Credit notes were enforced under the misspelt subject `CreditNode`. Rows
 * saved under it follow the corrected name.
 *
 * Opening an installed app now needs the InstalledApp `Launch` ability. Every
 * member could open one until now, so every existing role keeps that. The
 * admin role needs no row: it can do everything.
 */
exports.up = async (knex) => {
  await knex('role_permissions')
    .where({ subject: 'CreditNode' })
    .update({ subject: 'CreditNote' });

  const roles = await knex('roles')
    .whereNot({ slug: 'admin' })
    .orWhereNull('slug');

  if (roles.length > 0) {
    await knex('role_permissions').insert(
      roles.map((role) => ({
        roleId: role.id,
        subject: 'InstalledApp',
        ability: 'Launch',
        value: true,
      })),
    );
  }
};

exports.down = async (knex) => {
  await knex('role_permissions')
    .where({ subject: 'InstalledApp', ability: 'Launch' })
    .delete();
  await knex('role_permissions')
    .where({ subject: 'CreditNote' })
    .update({ subject: 'CreditNode' });
};
