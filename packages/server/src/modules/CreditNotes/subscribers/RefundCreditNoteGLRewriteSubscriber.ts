import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { events } from '@/common/events/events';
import { ICreditNoteEditedPayload } from '@/modules/CreditNotes/types/CreditNotes.types';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { RefundCreditNoteGLEntries } from '@/modules/CreditNoteRefunds/commands/RefundCreditNoteGLEntries';
import { RefundCreditNote } from '@/modules/CreditNoteRefunds/models/RefundCreditNote';

@Injectable()
export class RefundCreditNoteGLRewriteSubscriber {
  constructor(
    private readonly refundCreditGLEntries: RefundCreditNoteGLEntries,

    @Inject(RefundCreditNote.name)
    private readonly refundCreditNoteModel: TenantModelProxy<
      typeof RefundCreditNote
    >,
  ) {}

  /**
   * Rewrites the GL entries of the credit note's refunds once it is edited.
   * On cash basis each refund carries its share of the credit note's income
   * and VAT, so a refund written before the edit would keep the old figures.
   * @param {ICreditNoteEditedPayload} payload
   */
  @OnEvent(events.creditNote.onEdited)
  async rewriteRefundsGLEntriesOnCreditNoteEdited({
    oldCreditNote,
    trx,
  }: ICreditNoteEditedPayload) {
    const refunds = await this.refundCreditNoteModel()
      .query(trx)
      .where('creditNoteId', oldCreditNote.id);

    for (const refund of refunds) {
      await this.refundCreditGLEntries.revertRefundCreditGLEntries(
        refund.id,
        trx,
      );
      await this.refundCreditGLEntries.createRefundCreditGLEntries(
        refund.id,
        trx,
      );
    }
  }
}
