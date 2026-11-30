import { Inject, Injectable } from '@nestjs/common';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { SaleInvoice } from '../models/SaleInvoice';

/** Mutes or unmutes one invoice's overdue reminders (#119). */
@Injectable()
export class MuteSaleInvoiceReminders {
  constructor(
    @Inject(SaleInvoice.name)
    private readonly saleInvoiceModel: TenantModelProxy<typeof SaleInvoice>,
  ) {}

  /**
   * @param {number} saleInvoiceId
   * @param {boolean} muted
   * @returns {Promise<{ id: number; remindersMuted: boolean }>}
   */
  public async setMuted(saleInvoiceId: number, muted: boolean) {
    await this.saleInvoiceModel()
      .query()
      .findById(saleInvoiceId)
      .throwIfNotFound();
    await this.saleInvoiceModel()
      .query()
      .patch({ remindersMuted: muted })
      .where('id', saleInvoiceId);
    return { id: saleInvoiceId, remindersMuted: muted };
  }
}
