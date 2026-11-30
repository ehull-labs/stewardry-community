import { Knex } from 'knex';
import { CreatePaymentReceivedService } from '../PaymentReceived/commands/CreatePaymentReceived.serivce';
import { UnitOfWork } from '../Tenancy/TenancyDB/UnitOfWork.service';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { AccountRepository } from '../Accounts/repositories/Account.repository';
import { SaleInvoice } from '../SaleInvoices/models/SaleInvoice';
import { PaymentReceived } from '../PaymentReceived/models/PaymentReceived';
import { TenantModelProxy } from '../System/models/TenantBaseModel';

@Injectable()
export class CreatePaymentReceiveStripePayment {
  constructor(
    private readonly createPaymentReceivedService: CreatePaymentReceivedService,
    private readonly uow: UnitOfWork,
    private readonly accountRepository: AccountRepository,

    @Inject(SaleInvoice.name)
    private readonly saleInvoiceModel: TenantModelProxy<typeof SaleInvoice>,

    @Inject(PaymentReceived.name)
    private readonly paymentReceivedModel: TenantModelProxy<
      typeof PaymentReceived
    >,
  ) {}

  /**
   * Creates a payment received transaction associated to the given invoice.
   * @param {number} saleInvoiceId - Sale invoice id.
   * @param {number} paidAmount - Paid amount.
   * @param {string} currencyCode - Currency Stripe settled.
   * @param {string} stripePintentId - Payment intent or session idempotency key.
   */
  async createPaymentReceived(
    saleInvoiceId: number,
    paidAmount: number,
    currencyCode: string,
    stripePintentId: string,
  ) {
    if (!Number.isFinite(paidAmount) || paidAmount <= 0) {
      throw new BadRequestException(
        'Stripe reported an invalid payment amount.',
      );
    }

    // Create a payment received transaction under UOW envirement.
    return this.uow.withTransaction(async (trx: Knex.Transaction) => {
      // Serialise Stripe deliveries per invoice. The second delivery waits for
      // the first and then sees its intent id, rather than creating a duplicate.
      const invoice = await this.saleInvoiceModel()
        .query(trx)
        .findById(saleInvoiceId)
        .forUpdate()
        .throwIfNotFound();

      const existing = await this.paymentReceivedModel()
        .query(trx)
        .findOne('stripe_pintent_id', stripePintentId);
      if (existing) {
        return existing;
      }

      if (!invoice.isDelivered) {
        throw new ConflictException(
          'The Stripe payment cannot be applied to an undelivered invoice.',
        );
      }
      if (invoice.currencyCode?.toUpperCase() !== currencyCode.toUpperCase()) {
        throw new ConflictException(
          'The Stripe payment currency does not match the invoice.',
        );
      }

      // Finds or creates a new stripe payment clearing account (current asset).
      const stripeClearingAccount =
        await this.accountRepository.findOrCreateStripeClearing({}, trx);

      // If the invoice was adjusted after Checkout opened, apply no more than
      // its current balance. Any remainder remains an explicit customer credit
      // in the payment receive instead of overpaying the invoice.
      const amountToApply = Math.min(paidAmount, invoice.dueAmount);

      const paymentReceivedDTO = {
        customerId: invoice.customerId,
        paymentDate: new Date(),
        amount: paidAmount,
        // The payment is in the invoice's currency, so at its rate.
        exchangeRate: invoice.exchangeRate || 1,
        referenceNo: stripePintentId,
        stripePintentId,
        statement: '',
        depositAccountId: stripeClearingAccount.id,
        branchId: invoice.branchId,
        entries: [{ invoiceId: saleInvoiceId, paymentAmount: amountToApply }],
      };
      // Create a payment received transaction associated to the given invoice.
      await this.createPaymentReceivedService.createPaymentReceived(
        paymentReceivedDTO,
        trx,
      );
    });
  }
}
