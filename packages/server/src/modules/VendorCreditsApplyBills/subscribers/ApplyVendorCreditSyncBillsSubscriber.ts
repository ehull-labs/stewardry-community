import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { events } from '@/common/events/events';
import { ApplyVendorCreditSyncBillsService } from '../command/ApplyVendorCreditSyncBills.service';
import {
  IVendorCreditApplyToBillDeletedPayload,
  IVendorCreditApplyToBillsCreatedPayload,
} from '../types/VendorCreditApplyBills.types';

@Injectable()
export class ApplyVendorCreditSyncBillsSubscriber {
  constructor(
    private readonly syncBillsWithVendorCredit: ApplyVendorCreditSyncBillsService,
  ) {}

  /**
   * Increments the credited amount of the bills a vendor credit was applied to.
   * @param {IVendorCreditApplyToBillsCreatedPayload} payload
   */
  @OnEvent(events.vendorCredit.onApplyToInvoicesCreated)
  async incrementAppliedBillsOnceCreditCreated({
    vendorCreditAppliedBills,
    trx,
  }: IVendorCreditApplyToBillsCreatedPayload) {
    await this.syncBillsWithVendorCredit.incrementBillsCreditedAmount(
      vendorCreditAppliedBills,
      trx,
    );
  }

  /**
   * Decrements the credited amount of the bill once the application is deleted.
   * @param {IVendorCreditApplyToBillDeletedPayload} payload
   */
  @OnEvent(events.vendorCredit.onApplyToInvoicesDeleted)
  async decrementAppliedBillsOnceCreditDeleted({
    oldCreditAppliedToBill,
    trx,
  }: IVendorCreditApplyToBillDeletedPayload) {
    await this.syncBillsWithVendorCredit.decrementBillCreditedAmount(
      oldCreditAppliedToBill,
      trx,
    );
  }
}
