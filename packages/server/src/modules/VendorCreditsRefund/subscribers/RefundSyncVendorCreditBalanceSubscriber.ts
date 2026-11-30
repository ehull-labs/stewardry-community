import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { events } from '@/common/events/events';
import { RefundSyncCreditRefundedAmount } from '../commands/RefundSyncCreditRefundedAmount.service';
import {
  IRefundVendorCreditCreatedPayload,
  IRefundVendorCreditDeletedPayload,
} from '../types/VendorCreditRefund.types';

@Injectable()
export class RefundSyncVendorCreditBalanceSubscriber {
  constructor(
    private readonly refundSyncCreditRefunded: RefundSyncCreditRefundedAmount,
  ) {}

  /**
   * Increments the vendor credit's refunded amount once a refund is created.
   * @param {IRefundVendorCreditCreatedPayload} payload
   */
  @OnEvent(events.vendorCredit.onRefundCreated)
  async incrementRefundedAmountOnceRefundCreated({
    refundVendorCredit,
    trx,
  }: IRefundVendorCreditCreatedPayload) {
    await this.refundSyncCreditRefunded.incrementCreditRefundedAmount(
      refundVendorCredit.vendorCreditId,
      refundVendorCredit.amount,
      trx,
    );
  }

  /**
   * Decrements the vendor credit's refunded amount once a refund is deleted.
   * @param {IRefundVendorCreditDeletedPayload} payload
   */
  @OnEvent(events.vendorCredit.onRefundDeleted)
  async decrementRefundedAmountOnceRefundDeleted({
    oldRefundCredit,
    trx,
  }: IRefundVendorCreditDeletedPayload) {
    await this.refundSyncCreditRefunded.decrementCreditNoteRefundAmount(
      oldRefundCredit.vendorCreditId,
      oldRefundCredit.amount,
      trx,
    );
  }
}
