import { Inject, Injectable } from '@nestjs/common';
import { Knex } from 'knex';
import { SETTINGS_PROVIDER } from '@/modules/Settings/Settings.types';
import { SettingsStore } from '@/modules/Settings/SettingsStore';
import { SaleInvoice } from '@/modules/SaleInvoices/models/SaleInvoice';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { transactionIncrement } from '@/utils/transaction-increment';

const GROUP = 'sales_invoices';

/**
 * Numbers a Generated Invoice from the invoice auto-number sequence, even
 * when the organisation has turned auto-numbering off. With it on, invoice
 * creation already advances the sequence; with it off, this does.
 */
@Injectable()
export class RecurringInvoiceNumber {
  constructor(
    @Inject(SETTINGS_PROVIDER)
    private readonly settingsStore: () => SettingsStore,

    @Inject(SaleInvoice.name)
    private readonly saleInvoiceModel: TenantModelProxy<typeof SaleInvoice>,
  ) {}

  /**
   * The next free number in the sequence. A number already taken by a typed
   * invoice is skipped.
   */
  public async take(trx?: Knex.Transaction): Promise<string> {
    const store = await this.settingsStore();
    const autoIncrement = store.get({ group: GROUP, key: 'auto_increment' });
    const prefix = store.get({ group: GROUP, key: 'number_prefix' }, '');
    let next = String(store.get({ group: GROUP, key: 'next_number' }, '1'));

    for (let tries = 0; tries < 100; tries += 1) {
      const taken = await this.saleInvoiceModel()
        .query(trx)
        .findOne('invoiceNo', `${prefix}${next}`);
      if (!taken) break;
      next = transactionIncrement(next);
    }
    const number = `${prefix}${next}`;

    // With auto-numbering on, the created invoice moves the sequence on; it
    // must start from the number taken here.
    store.set(
      { group: GROUP, key: 'next_number' },
      autoIncrement ? next : transactionIncrement(next),
    );
    await store.save();
    return number;
  }
}
