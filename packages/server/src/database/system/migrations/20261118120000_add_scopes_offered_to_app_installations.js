/**
 * What the app's listing asked for when the installation's access was last
 * consented to, whether each scope was granted or declined. A listing that
 * later asks for more is pending only for what is beyond this, so a scope
 * someone unticked at install is never presented as new.
 *
 * Existing installations take their app's current listing: nothing they have
 * today shows as pending, and anything the listing adds from now on does.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = async function (knex) {
  await knex.schema.table('app_installations', (table) => {
    table.json('scopes_offered').nullable();
  });
  const rows = await knex('app_installations')
    .join('marketplace_apps', 'marketplace_apps.id', 'app_installations.app_id')
    .select('app_installations.id', 'marketplace_apps.scopes_requested');
  for (const row of rows) {
    const requested = row.scopesRequested ?? row.scopes_requested ?? null;
    await knex('app_installations')
      .where('id', row.id)
      .update({
        scopes_offered:
          typeof requested === 'string'
            ? requested
            : JSON.stringify(requested ?? []),
      });
  }
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function (knex) {
  return knex.schema.table('app_installations', (table) => {
    table.dropColumn('scopes_offered');
  });
};
