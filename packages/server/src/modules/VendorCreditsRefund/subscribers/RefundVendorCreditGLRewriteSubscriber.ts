import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { events } from '@/common/events/events';
import { IVendorCreditEditedPayload } from '@/modules/VendorCredit/types/VendorCredit.types';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { RefundVendorCreditGLEntries } from '../commands/RefundVendorCreditGLEntries';
import { RefundVendorCredit } from '../models/RefundVendorCredit';

@Injectable()
export class RefundVendorCreditGLRewriteSubscriber {
  constructor(
    private readonly refundVendorCreditGLEntries: RefundVendorCreditGLEntries,

    @Inject(RefundVendorCredit.name)
    private readonly refundVendorCreditModel: TenantModelProxy<
      typeof RefundVendorCredit
    >,
  ) {}

  /**
   * Rewrites the GL entries of the vendor credit's refunds once it is edited.
   * On cash basis each refund carries its share of the credit's costs and
   * VAT, so a refund written before the edit would keep the old figures.
   * @param {IVendorCreditEditedPayload} payload
   */
  @OnEvent(events.vendorCredit.onEdited)
  async rewriteRefundsGLEntriesOnVendorCreditEdited({
    oldVendorCredit,
    trx,
  }: IVendorCreditEditedPayload) {
    const refunds = await this.refundVendorCreditModel()
      .query(trx)
      .where('vendorCreditId', oldVendorCredit.id);

    for (const refund of refunds) {
      await this.refundVendorCreditGLEntries.revertRefundVendorCreditGLEntries(
        refund.id,
        trx,
      );
      await this.refundVendorCreditGLEntries.createRefundVendorCreditGLEntries(
        refund.id,
        trx,
      );
    }
  }
}
