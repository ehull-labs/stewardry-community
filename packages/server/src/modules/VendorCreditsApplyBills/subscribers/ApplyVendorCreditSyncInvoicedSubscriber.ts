import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { sumBy } from 'lodash';
import { events } from '@/common/events/events';
import { ApplyVendorCreditSyncInvoicedService } from '../command/ApplyVendorCreditSyncInvoiced.service';
import {
  IVendorCreditApplyToBillDeletedPayload,
  IVendorCreditApplyToBillsCreatedPayload,
} from '../types/VendorCreditApplyBills.types';

@Injectable()
export class ApplyVendorCreditSyncInvoicedSubscriber {
  constructor(
    private readonly syncCreditWithInvoiced: ApplyVendorCreditSyncInvoicedService,
  ) {}

  /**
   * Increments the vendor credit's invoiced amount once it is applied.
   * @param {IVendorCreditApplyToBillsCreatedPayload} payload
   */
  @OnEvent(events.vendorCredit.onApplyToInvoicesCreated)
  async incrementCreditInvoicedOnceApplied({
    vendorCredit,
    vendorCreditAppliedBills,
    trx,
  }: IVendorCreditApplyToBillsCreatedPayload) {
    await this.syncCreditWithInvoiced.incrementVendorCreditInvoicedAmount(
      vendorCredit.id,
      sumBy(vendorCreditAppliedBills, 'amount'),
      trx,
    );
  }

  /**
   * Decrements the vendor credit's invoiced amount once an application is
   * deleted.
   * @param {IVendorCreditApplyToBillDeletedPayload} payload
   */
  @OnEvent(events.vendorCredit.onApplyToInvoicesDeleted)
  async decrementCreditInvoicedOnceApplyDeleted({
    oldCreditAppliedToBill,
    trx,
  }: IVendorCreditApplyToBillDeletedPayload) {
    await this.syncCreditWithInvoiced.decrementVendorCreditInvoicedAmount(
      oldCreditAppliedToBill.vendorCreditId,
      oldCreditAppliedToBill.amount,
      trx,
    );
  }
}
