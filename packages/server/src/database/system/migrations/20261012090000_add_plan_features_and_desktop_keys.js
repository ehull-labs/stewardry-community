/**
 * Plans say what they include, and API keys say which client asked for them.
 *
 * `subscription_plans.features` lists what a plan unlocks beyond the basics
 * (today only `desktop`, for the desktop app). `api_keys.client` marks keys
 * minted by a first-party client (today only `desktop`), so the platform can
 * refuse them once the organisation's plan no longer includes that client.
 *
 * Stewardry's own paid plans, Standard and Plus (GBP, monthly, per
 * organisation), are added if missing, both including the desktop. Nothing is
 * enforced until PLAN_ENTITLEMENTS_ENFORCED is switched on, so a self-hosted
 * instance without billing is unaffected.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
const STEWARDRY_PLANS = [
  { slug: 'standard', name: 'Standard', price: 12, index: 10 },
  { slug: 'plus', name: 'Plus', price: 22, index: 20 },
];

exports.up = async function (knex) {
  await knex.schema.table('subscription_plans', (table) => {
    table.json('features').nullable();
  });
  await knex.schema.table('api_keys', (table) => {
    table.string('client', 32).nullable();
  });

  const now = new Date();
  for (const plan of STEWARDRY_PLANS) {
    const existing = await knex('subscription_plans')
      .where('slug', plan.slug)
      .first();
    if (existing) {
      continue;
    }
    await knex('subscription_plans').insert({
      ...plan,
      active: true,
      currency: 'GBP',
      invoice_period: 1,
      invoice_interval: 'month',
      features: JSON.stringify(['desktop']),
      created_at: now,
      updated_at: now,
    });
  }
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = async function (knex) {
  // A plan someone is subscribed to stays; the rest go.
  await knex('subscription_plans')
    .whereIn(
      'slug',
      STEWARDRY_PLANS.map((plan) => plan.slug),
    )
    .whereNotExists(
      knex('subscription_plan_subscriptions')
        .select(1)
        .whereRaw(
          'subscription_plan_subscriptions.plan_id = subscription_plans.id',
        ),
    )
    .delete();
  await knex.schema.table('api_keys', (table) => {
    table.dropColumn('client');
  });
  await knex.schema.table('subscription_plans', (table) => {
    table.dropColumn('features');
  });
};
