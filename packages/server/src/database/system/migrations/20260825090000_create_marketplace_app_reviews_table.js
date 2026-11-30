/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function (knex) {
  return knex.schema.createTable('marketplace_app_reviews', (table) => {
    table.increments('id');

    table
      .integer('app_id')
      .unsigned()
      .notNullable()
      .index()
      .references('id')
      .inTable('marketplace_apps')
      .onDelete('CASCADE');

    // submitted | published | rejected | suspended | reinstated
    table.string('action').notNullable().index();
    table.string('from_status').notNullable();
    table.string('to_status').notNullable();

    table
      .integer('actor_user_id')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('users');

    // Denormalized on purpose: the admin allowlist is an env var, and a user
    // row can be deleted. The audit trail has to survive both.
    table.string('actor_email').nullable();

    // Required at the service layer for the reject and suspend verdicts, and
    // optional everywhere else, so the column itself stays nullable.
    table.text('reason').nullable();

    // The scope rows the reviewer objected to when writing the verdict.
    table.json('problem_scopes').nullable();

    // The financial-tier scopes the reviewer personally signed off at publish.
    table.json('attested_scopes').nullable();

    // The scope ceiling as it stood at the moment of the verdict. This is what
    // the next submission is diffed against, so it is load-bearing rather than
    // decorative.
    table.json('scopes_snapshot').notNullable();

    // Rows are append-only: written inside the same transaction as the status
    // patch they record, and never updated or deleted afterwards.
    table.dateTime('created_at').notNullable().defaultTo(knex.fn.now()).index();
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function (knex) {
  return knex.schema.dropTableIfExists('marketplace_app_reviews');
};
