import { LedgerStorageService } from '@/modules/Ledger/LedgerStorage.service';
import { Inject, Injectable } from '@nestjs/common';
import { RefundCreditNote } from '../models/RefundCreditNote';
import { Ledger } from '@/modules/Ledger/Ledger';
import { Knex } from 'knex';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { Account } from '@/modules/Accounts/models/Account.model';
import { ILedgerEntry } from '@/modules/Ledger/types/Ledger.types';
import { AccountNormal } from '@/interfaces/Account';
import { AccountingBasis } from '@/common/types/AccountingBasis';
import { AccountRepository } from '@/modules/Accounts/repositories/Account.repository';
import { CreditNoteGL } from '@/modules/CreditNotes/commands/CreditNoteGL';
import {
  getCashBasisDifferenceEntries,
  getCashBasisSettlementEntries,
  settledShare,
} from '@/modules/Ledger/CashBasis';

@Injectable()
export class RefundCreditNoteGLEntries {
  constructor(
    private readonly ledgerStorage: LedgerStorageService,
    private readonly accountRepository: AccountRepository,

    @Inject(Account.name)
    private readonly accountModel: TenantModelProxy<typeof Account>,

    @Inject(RefundCreditNote.name)
    private readonly refundCreditNoteModel: TenantModelProxy<
      typeof RefundCreditNote
    >,
  ) {}

  /**
   * Retrieves the refund credit common GL entry.
   * @param {IRefundCreditNote} refundCreditNote
   * @returns
   */
  private getRefundCreditCommonGLEntry = (
    refundCreditNote: RefundCreditNote,
  ) => {
    return {
      currencyCode: refundCreditNote.currencyCode,
      exchangeRate: refundCreditNote.exchangeRate,

      transactionType: 'RefundCreditNote',
      transactionId: refundCreditNote.id,
      date: refundCreditNote.date,
      userId: refundCreditNote.userId,

      referenceNumber: refundCreditNote.referenceNo,

      createdAt: refundCreditNote.createdAt,
      indexGroup: 10,

      credit: 0,
      debit: 0,

      note: refundCreditNote.description,
      branchId: refundCreditNote.branchId,
    };
  };

  /**
   * Retrieves the refudn credit receivable GL entry.
   * @param   {IRefundCreditNote} refundCreditNote
   * @param   {number} ARAccountId
   * @returns {ILedgerEntry}
   */
  private getRefundCreditGLReceivableEntry = (
    refundCreditNote: RefundCreditNote,
    ARAccountId: number,
  ): ILedgerEntry => {
    const commonEntry = this.getRefundCreditCommonGLEntry(refundCreditNote);

    return {
      ...commonEntry,
      debit: refundCreditNote.amount,
      accountId: ARAccountId,
      contactId: refundCreditNote.creditNote.customerId,
      index: 1,
      accountNormal: AccountNormal.DEBIT,
      // On cash basis the refund gives back income, not the debtor's credit.
      basis: AccountingBasis.Accrual,
    };
  };

  /**
   * Retrieves the refund credit withdrawal GL entry.
   * @param   {number} refundCreditNote
   * @returns {ILedgerEntry}
   */
  private getRefundCreditGLWithdrawalEntry = (
    refundCreditNote: RefundCreditNote,
  ): ILedgerEntry => {
    const commonEntry = this.getRefundCreditCommonGLEntry(refundCreditNote);

    return {
      ...commonEntry,
      credit: refundCreditNote.amount,
      accountId: refundCreditNote.fromAccountId,
      index: 2,
      accountNormal: AccountNormal.DEBIT,
    };
  };

  /**
   * Retrieve the refund credit note GL entries.
   * @param {IRefundCreditNote} refundCreditNote
   * @param {number} receivableAccount
   * @returns {ILedgerEntry[]}
   */
  public getRefundCreditGLEntries(
    refundCreditNote: RefundCreditNote,
    ARAccountId: number,
  ): ILedgerEntry[] {
    const receivableEntry = this.getRefundCreditGLReceivableEntry(
      refundCreditNote,
      ARAccountId,
    );
    const withdrawalEntry =
      this.getRefundCreditGLWithdrawalEntry(refundCreditNote);

    return [receivableEntry, withdrawalEntry];
  }

  /**
   * Creates refund credit GL entries.
   * @param {IRefundCreditNote} refundCreditNote
   * @param {Knex.Transaction} trx
   */
  public createRefundCreditGLEntries = async (
    refundCreditNoteId: number,
    trx?: Knex.Transaction,
  ) => {
    // Retrieve the refund with associated credit note.
    const refundCreditNote = await this.refundCreditNoteModel()
      .query(trx)
      .findById(refundCreditNoteId)
      .withGraphFetched('creditNote.entries.item');

    // Receivable account A/R.
    const receivableAccount = await this.accountModel()
      .query()
      .findOne('slug', 'accounts-receivable');
    // Retrieve refund credit GL entries.
    const refundGLEntries = this.getRefundCreditGLEntries(
      refundCreditNote,
      receivableAccount.id,
    );
    const cashBasisEntries = await this.getRefundCreditCashBasisEntries(
      refundCreditNote,
      trx,
    );
    const ledger = new Ledger([...refundGLEntries, ...cashBasisEntries]);

    // Saves refund ledger entries.
    await this.ledgerStorage.commit(ledger, trx);
  };

  /**
   * Reverts refund credit note GL entries.
   * @param {number} refundCreditNoteId
   * @param {number} receivableAccount
   * @param {Knex.Transaction} trx
   */
  public revertRefundCreditGLEntries = async (
    refundCreditNoteId: number,
    trx?: Knex.Transaction,
  ) => {
    await this.ledgerStorage.deleteByReference(
      refundCreditNoteId,
      'RefundCreditNote',
      trx,
    );
  };

  /**
   * The refund's cash-basis entries: the credit note's income, VAT, discount
   * and adjustment by the share of it refunded, dated on the refund. The bank
   * line is shared with the accrual basis.
   * @param {RefundCreditNote} refundCreditNote - With the credit note's lines.
   * @param {Knex.Transaction} trx
   * @returns {Promise<ILedgerEntry[]>}
   */
  public getRefundCreditCashBasisEntries = async (
    refundCreditNote: RefundCreditNote,
    trx?: Knex.Transaction,
  ): Promise<ILedgerEntry[]> => {
    const creditNote = refundCreditNote.creditNote;

    if (!creditNote?.entries) return [];

    const ARAccount =
      await this.accountRepository.findOrCreateAccountReceivable(
        creditNote.currencyCode,
        {},
        trx,
      );
    const discountAccount =
      await this.accountRepository.findOrCreateDiscountAccount({}, trx);
    const adjustmentAccount =
      await this.accountRepository.findOrCreateOtherChargesAccount({}, trx);
    const taxPayableAccount =
      await this.accountRepository.findOrCreateTaxPayable({}, trx);

    const creditNoteEntries = new CreditNoteGL(creditNote)
      .setARAccountId(ARAccount.id)
      .setTaxPayableAccountId(taxPayableAccount.id)
      .setDiscountAccountId(discountAccount.id)
      .setAdjustmentAccountId(adjustmentAccount.id)
      .getCreditNoteLedger()
      .getEntries();

    const common = {
      ...this.getRefundCreditCommonGLEntry(refundCreditNote),
      basis: AccountingBasis.Cash,
    };
    const settlement = getCashBasisSettlementEntries({
      documentEntries: creditNoteEntries,
      isControlEntry: (line) => line.accountId === ARAccount.id,
      share: settledShare(refundCreditNote.amount, creditNote.total),
      common,
    });
    // The bank paid out the refund: the cash lines net to the same debit.
    // Anything the credit note's own rate leaves over stays with the customer.
    return [
      ...settlement,
      ...getCashBasisDifferenceEntries(settlement, -refundCreditNote.amount, {
        ...common,
        accountId: ARAccount.id,
        contactId: creditNote.customerId,
        accountNormal: AccountNormal.DEBIT,
        index: 1,
        indexGroup: 50,
      }),
    ];
  };
}
