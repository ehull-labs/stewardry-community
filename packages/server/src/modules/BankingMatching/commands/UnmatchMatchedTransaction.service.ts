import { Knex } from 'knex';
import { Inject, Injectable } from '@nestjs/common';
import { IBankTransactionUnmatchingEventPayload } from '../types';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UnitOfWork } from '../../Tenancy/TenancyDB/UnitOfWork.service';
import { events } from '@/common/events/events';
import { MatchedBankTransaction } from '../models/MatchedBankTransaction';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { PaymentReceived } from '@/modules/PaymentReceived/models/PaymentReceived';
import { BillPayment } from '@/modules/BillPayments/models/BillPayment';
import { DeletePaymentReceivedService } from '@/modules/PaymentReceived/commands/DeletePaymentReceived.service';
import { DeleteBillPayment } from '@/modules/BillPayments/commands/DeleteBillPayment.service';

/**
 * Reference types of the payments the matching services create when a bank
 * transaction is matched with an invoice or a bill. Users cannot match a
 * payment directly (see MatchTransactionsTypes), so a link of one of these
 * types always points at a match-created payment.
 */
export const MATCH_CREATED_PAYMENT_TYPES = ['PaymentReceive', 'BillPayment'];

@Injectable()
export class UnmatchMatchedBankTransaction {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly eventPublisher: EventEmitter2,
    private readonly deletePaymentReceivedService: DeletePaymentReceivedService,
    private readonly deleteBillPaymentService: DeleteBillPayment,

    @Inject(MatchedBankTransaction.name)
    private readonly matchedBankTransactionModel: TenantModelProxy<
      typeof MatchedBankTransaction
    >,

    @Inject(PaymentReceived.name)
    private readonly paymentReceivedModel: TenantModelProxy<
      typeof PaymentReceived
    >,

    @Inject(BillPayment.name)
    private readonly billPaymentModel: TenantModelProxy<typeof BillPayment>,
  ) {}

  /**
   * Unmatch the matched the given uncategorized bank transaction, and deletes
   * the payments the match created.
   * @param {number} uncategorizedTransactionId - Uncategorized transaction id.
   * @returns {Promise<void>}
   */
  public unmatchMatchedTransaction(
    uncategorizedTransactionId: number,
  ): Promise<void> {
    return this.uow.withTransaction(async (trx) => {
      await this.eventPublisher.emitAsync(events.bankMatch.onUnmatching, {
        uncategorizedTransactionId,
        trx,
      } as IBankTransactionUnmatchingEventPayload);

      const links = await this.matchedBankTransactionModel()
        .query(trx)
        .where('uncategorizedTransactionId', uncategorizedTransactionId)
        .forUpdate();

      // Deletes the links first: the delete guards reject deleting a payment
      // that is still matched with a bank transaction.
      await this.matchedBankTransactionModel()
        .query(trx)
        .where('uncategorizedTransactionId', uncategorizedTransactionId)
        .delete();

      const paymentLinks = links.filter((link) =>
        MATCH_CREATED_PAYMENT_TYPES.includes(link.referenceType),
      );
      for (const link of paymentLinks) {
        await this.deleteMatchCreatedPayment(
          link.referenceType,
          link.referenceId,
          trx,
        );
      }
      await this.eventPublisher.emitAsync(events.bankMatch.onUnmatched, {
        uncategorizedTransactionId,
        trx,
      } as IBankTransactionUnmatchingEventPayload);
    });
  }

  /**
   * Deletes the given match-created payment through its delete service, so its
   * GL entries and the invoice or bill paid amount are reversed.
   * @param {string} referenceType - `PaymentReceive` or `BillPayment`.
   * @param {number} referenceId - The payment id.
   * @param {Knex.Transaction} trx - The unmatch transaction.
   */
  private async deleteMatchCreatedPayment(
    referenceType: string,
    referenceId: number,
    trx: Knex.Transaction,
  ): Promise<void> {
    // Bank transactions matched together share one payment, linked to each of
    // them. Keep it while another bank transaction is still matched with it.
    const otherLink = await this.matchedBankTransactionModel()
      .query(trx)
      .findOne({ referenceType, referenceId });

    if (otherLink) return;

    if (referenceType === 'PaymentReceive') {
      // The payment may already be gone: before the delete guards worked it
      // could be deleted while matched, leaving the link behind.
      const payment = await this.paymentReceivedModel()
        .query(trx)
        .findById(referenceId);

      if (payment) {
        await this.deletePaymentReceivedService.deletePaymentReceive(
          referenceId,
          trx,
        );
      }
    } else if (referenceType === 'BillPayment') {
      const payment = await this.billPaymentModel()
        .query(trx)
        .findById(referenceId);

      if (payment) {
        await this.deleteBillPaymentService.deleteBillPayment(referenceId, trx);
      }
    }
  }
}
