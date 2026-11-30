/*
 * Recurring invoices (#35). A Recurring Profile is a saved invoice plus a
 * schedule; its lines are items_entries rows with the reference type
 * `RecurringInvoiceProfile`. Each Occurrence is one scheduled date, and makes
 * exactly one Generated Invoice: the unique key on (profile, date) is what
 * stops a retried job from making a second.
 *
 * A Generated Invoice keeps only a link back to its profile. Deleting the
 * profile keeps the invoice and clears the link.
 */
exports.up = async (knex) => {
  await knex.schema.createTable('recurring_invoice_profiles', (table) => {
    table.increments();
    table
      .integer('customer_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('contacts')
      .index();
    table.string('currency_code', 3);
    table.integer('branch_id').unsigned().nullable();
    table.integer('warehouse_id').unsigned().nullable();
    table.integer('project_id').unsigned().nullable();
    table.integer('pdf_template_id').unsigned().nullable();
    table.string('reference_no').nullable();
    table.text('invoice_message').nullable();
    table.text('terms_conditions').nullable();
    table.boolean('is_inclusive_tax').notNullable().defaultTo(false);
    table.decimal('discount', 13, 3).nullable();
    table.string('discount_type', 16).nullable();
    table.decimal('adjustment', 13, 3).nullable();

    // What an Occurrence does, and when the invoice it makes falls due.
    table.string('action', 16).notNullable().defaultTo('draft');
    table.integer('due_days').unsigned().notNullable().defaultTo(0);

    // The schedule.
    table.string('unit', 8).notNullable();
    table.integer('interval').unsigned().notNullable().defaultTo(1);
    table.date('start_date').notNullable();
    table.date('end_date').nullable();
    table.integer('invoices_limit').unsigned().nullable();

    // Where it has got to.
    table.string('status', 16).notNullable().defaultTo('active').index();
    table
      .integer('next_occurrence_index')
      .unsigned()
      .notNullable()
      .defaultTo(0);
    table.date('next_occurrence_date').nullable().index();
    table.integer('invoices_made').unsigned().notNullable().defaultTo(0);

    table.integer('user_id').unsigned().nullable();
    table.timestamps();
  });

  await knex.schema.createTable('recurring_invoice_occurrences', (table) => {
    table.increments();
    table
      .integer('profile_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('recurring_invoice_profiles')
      .onDelete('CASCADE');
    table.date('occurrence_date').notNullable();
    table.string('status', 16).notNullable();
    table.integer('sale_invoice_id').unsigned().nullable();
    table.text('failure_reason').nullable();
    table.timestamps();
    table.unique(['profile_id', 'occurrence_date']);
  });

  await knex.schema.table('sales_invoices', (table) => {
    table
      .integer('recurring_profile_id')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('recurring_invoice_profiles')
      .onDelete('SET NULL')
      .index();
  });
};

exports.down = async (knex) => {
  await knex.schema.table('sales_invoices', (table) => {
    table.dropForeign(['recurring_profile_id']);
    table.dropColumn('recurring_profile_id');
  });
  await knex.schema.dropTableIfExists('recurring_invoice_occurrences');
  await knex.schema.dropTableIfExists('recurring_invoice_profiles');
};
