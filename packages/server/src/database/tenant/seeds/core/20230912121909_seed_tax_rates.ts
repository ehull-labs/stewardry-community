import { TenantSeeder } from '@/libs/migration-seed/TenantSeeder';
import { initialTaxRatesFor } from '../data/TaxRates';

export default class SeedTaxRates extends TenantSeeder {
  /**
   * Seeds initial tax rates to the organization: UK VAT rates for an
   * organisation in Great Britain, the generic set elsewhere.
   */
  up(knex) {
    const taxRates = initialTaxRatesFor(this.tenant.metadata?.location);

    return knex('tax_rates').then(async () => {
      // Inserts seed entries.
      return knex('tax_rates').insert(taxRates);
    });
  }
}
