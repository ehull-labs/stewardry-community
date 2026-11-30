import { TenantSeeder } from '@/libs/migration-seed/TenantSeeder';

/**
 * Seeds the default income account (#117) as Sales: the account a free-text
 * line is booked to unless the line names one of its own. Organisations that
 * existed before this seed get it from the migration of the same name.
 */
export default class SeedDefaultIncomeAccount extends TenantSeeder {
  async up(knex) {
    const sales = await knex('accounts')
      .where('slug', 'sales-of-product-income')
      .first();
    if (!sales) return;

    return knex('settings').insert([
      { group: 'sales', key: 'default_income_account', value: sales.id },
    ]);
  }
}
