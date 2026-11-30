import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { uniq } from 'lodash';
import { events } from '@/common/events/events';
import { IBillEditedPayload } from '@/modules/Bills/Bills.types';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { BillPaymentGLEntries } from '../commands/BillPaymentGLEntries';
import { BillPaymentEntry } from '../models/BillPaymentEntry';

@Injectable()
export class BillPaymentsGLRewriteSubscriber {
  constructor(
    private readonly billPaymentGLEntries: BillPaymentGLEntries,

    @Inject(BillPaymentEntry.name)
    private readonly billPaymentEntryModel: TenantModelProxy<
      typeof BillPaymentEntry
    >,
  ) {}

  /**
   * Rewrites the GL entries of the bill's payments once the bill is edited.
   * On cash basis each payment carries its share of the bill's costs and VAT,
   * so a payment written before the edit would keep the old figures.
   * @param {IBillEditedPayload} payload
   */
  @OnEvent(events.bill.onEdited)
  async rewritePaymentsGLEntriesOnBillEdited({
    oldBill,
    trx,
  }: IBillEditedPayload) {
    const entries = await this.billPaymentEntryModel()
      .query(trx)
      .where('billId', oldBill.id);

    for (const paymentId of uniq(entries.map((e) => e.billPaymentId))) {
      await this.billPaymentGLEntries.rewritePaymentGLEntries(paymentId, trx);
    }
  }
}
