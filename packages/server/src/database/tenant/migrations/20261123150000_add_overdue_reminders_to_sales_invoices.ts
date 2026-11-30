/*
 * Overdue reminders (#119).
 *
 * An invoice can mute its own reminders, and keeps how many it has had and
 * the organisation's local date the last one went, so a run sends at most
 * one a day and none after the last. Every existing invoice starts unmuted
 * with none sent: reminders are off until the organisation turns them on.
 */
exports.up = async (knex) => {
  await knex.schema.table('sales_invoices', (table) => {
    table.boolean('reminders_muted').notNullable().defaultTo(false);
    table.integer('reminders_sent').unsigned().notNullable().defaultTo(0);
    table.date('last_reminder_on').nullable();
  });
};

exports.down = async (knex) => {
  await knex.schema.table('sales_invoices', (table) => {
    table.dropColumn('last_reminder_on');
    table.dropColumn('reminders_sent');
    table.dropColumn('reminders_muted');
  });
};
