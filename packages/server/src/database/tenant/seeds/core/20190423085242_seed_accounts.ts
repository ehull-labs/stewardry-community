import { TenantSeeder } from '@/libs/migration-seed/TenantSeeder';
import { usesSelfAssessment } from '@/modules/Organization/BusinessType';
import { chartFor } from '../data/accounts';

export default class SeedAccounts extends TenantSeeder {
  /**
   * Seeds the chart of accounts for the organisation's business type. A
   * sole trader's or partnership's chart is named in the organisation's
   * language where its names are intl keys; every other chart is seeded
   * exactly as it was before self-employment accounts existed.
   */
  up(knex) {
    const { businessType } = this.tenant.metadata;
    const chart = chartFor(businessType);
    const options = usesSelfAssessment(businessType)
      ? { lang: this.tenant.metadata.language || undefined }
      : undefined;
    const data = chart.map((account) => ({
      ...account,
      name: this.i18n.t(account.name, options),
      description: account.description
        ? this.i18n.t(account.description, options)
        : '',
      currencyCode: this.tenant.metadata.baseCurrency,
      seededAt: new Date(),
    }));
    return knex('accounts').then(async () => {
      // Inserts seed entries.
      return knex('accounts').insert(data);
    });
  }
}
