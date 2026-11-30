/*
 * The plan an organisation is on, as an external billing service last set it.
 *
 * The core keeps no prices and no plan definitions of its own here: the
 * billing service decides what a plan is and writes the outcome — a plan code,
 * the features it unlocks, named numeric limits, and the roles whose members
 * don't count towards a member limit. One row per organisation, replaced
 * whole on every write. No row means the billing service has never set one,
 * and the older subscription-based plan applies.
 */
exports.up = function (knex) {
  return knex.schema.createTable('organization_plan_records', (table) => {
    table.increments('id');

    // bigInteger, not integer: tenants.id is a bigint, and a foreign key on a
    // narrower column is rejected outright.
    table
      .bigInteger('tenant_id')
      .unsigned()
      .notNullable()
      .unique()
      .references('id')
      .inTable('tenants')
      .onDelete('CASCADE');

    table.string('plan_code', 100).notNullable();

    // ["feature", ...]
    table.json('features').nullable();
    // { "limit_name": number, ... } — a name left out is unlimited.
    table.json('limits').nullable();
    // [roleId | "role-slug", ...]
    table.json('uncounted_roles').nullable();

    table.timestamps(false, true);
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('organization_plan_records');
};
