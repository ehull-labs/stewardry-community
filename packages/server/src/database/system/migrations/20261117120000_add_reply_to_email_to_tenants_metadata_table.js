/*
 * Where client replies to a business email go. Business emails are sent from
 * Stewardry's own address in the business's name (ADR 0001), so Reply-To is
 * how a reply reaches the business. Nullable: when it is empty, replies go to
 * the person who sent the email.
 */
exports.up = function (knex) {
  return knex.schema.table('tenants_metadata', (table) => {
    table.string('reply_to_email', 255).nullable();
  });
};

exports.down = function (knex) {
  return knex.schema.table('tenants_metadata', (table) => {
    table.dropColumn('reply_to_email');
  });
};
