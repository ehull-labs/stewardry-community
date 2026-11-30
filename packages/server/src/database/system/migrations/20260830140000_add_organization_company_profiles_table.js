/*
 * The verified company record.
 *
 * Stewardry owns this: it is fetched from the Companies House register and
 * kept here so every app that needs a company's details reads the same row
 * rather than each keeping its own copy and drifting.
 *
 * Two things make it a table of its own rather than more columns on
 * tenants_metadata. It carries provenance — where each value came from and
 * when — which metadata columns have nowhere to put; and it keeps the raw
 * register response, so a disagreement later can be settled by looking at
 * what the register actually said rather than by argument.
 *
 * Verified values and user overrides are stored apart on purpose. Merging
 * them would lose the distinction between what the register confirmed and
 * what somebody typed over it, and that distinction is the point.
 */
exports.up = function (knex) {
  return knex.schema.createTable('organization_company_profiles', (table) => {
    table.increments('id');

    // One profile per organisation.
    // bigInteger, not integer: tenants.id is a bigint, and a foreign key on a
    // narrower column is rejected outright — which leaves the table created
    // and the migration unrecorded, the worst of both.
    table
      .bigInteger('tenant_id')
      .unsigned()
      .notNullable()
      .unique()
      .references('id')
      .inTable('tenants')
      .onDelete('CASCADE');

    // As looked up. company_number is what was searched for and is never
    // itself an override: changing it means looking up a different company.
    table.string('company_number', 20).notNullable();
    table.string('company_name', 255).nullable();
    table.string('company_status', 60).nullable();
    table.string('company_type', 60).nullable();
    table.date('incorporation_date').nullable();
    table.text('registered_office').nullable();
    table.json('sic_codes').nullable();

    // The day and month the accounting year ends. Stored as two integers
    // because the register gives no year: it recurs.
    table.integer('accounting_reference_day').nullable();
    table.integer('accounting_reference_month').nullable();

    table.date('last_accounts_made_up_to').nullable();
    table.date('next_accounts_period_start').nullable();
    table.date('next_accounts_period_end').nullable();
    table.date('next_accounts_due').nullable();

    // Provenance. source is how the row was last established; fetched_at is
    // when the register was actually asked, which is what a consumer needs to
    // judge staleness for itself.
    table.string('source', 30).notNullable().defaultTo('companies_house');
    table.datetime('fetched_at').nullable();

    // What the register returned, verbatim, so the mapping above can be
    // checked against its input rather than trusted.
    table.json('raw_profile').nullable();

    // Field-level values a person typed over the verified ones, as
    // { field: value }. Empty when nothing has been overridden.
    table.json('overrides').nullable();

    table.timestamps(false, true);
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('organization_company_profiles');
};
