import { Knex } from 'knex';
import * as moment from 'moment';
import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { v4 as uuidv4 } from 'uuid';
import { GeneratePaymentLinkTransformer } from './GeneratePaymentLink.transformer';
import { UnitOfWork } from '@/modules/Tenancy/TenancyDB/UnitOfWork.service';
import { TransformerInjectable } from '@/modules/Transformer/TransformerInjectable.service';
import { events } from '@/common/events/events';
import { PaymentLink } from '@/modules/PaymentLinks/models/PaymentLink';
import { SaleInvoice } from '../models/SaleInvoice';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class GenerateShareLink {
  constructor(
    private uow: UnitOfWork,
    private eventPublisher: EventEmitter2,
    private transformer: TransformerInjectable,
    private tenancyContext: TenancyContext,
    private configService: ConfigService,

    @Inject(SaleInvoice.name)
    private saleInvoiceModel: TenantModelProxy<typeof SaleInvoice>,

    @Inject(PaymentLink.name)
    private paymentLinkModel: typeof PaymentLink,
  ) {}

  /**
   * Generates private or public payment link for the given sale invoice.
   * @param {number} saleInvoiceId - Sale invoice id.
   * @param {string} publicity - Public or private.
   * @param {string} expiryTime  - Expiry time.
   */
  /**
   * Returns the invoice's payment link, creating it the first time. An
   * invoice has one link: every email and every share reuses it, so a
   * customer's older email still works and nothing piles up.
   *
   * The link stays payable until the invoice is paid or voided. A link
   * shared by hand may be given an expiry date; sending the invoice by
   * email (no expiry) clears it, since that email must keep working.
   * @param {number} saleInvoiceId - Sale invoice id.
   * @param {string} publicity - `public` (anyone with the link) or `private`.
   * @param {string} expiryTime - Optional date the link expires at day end.
   */
  async generatePaymentLink(
    saleInvoiceId: number,
    publicity: string = 'public',
    expiryTime: string = '',
  ) {
    const foundInvoice = await this.saleInvoiceModel()
      .query()
      .findById(saleInvoiceId)
      .throwIfNotFound();
    const tenant = await this.tenancyContext.getTenant();
    const expiryAt = expiryTime
      ? moment(expiryTime).endOf('day').toDate()
      : null;

    const commonEventPayload = {
      saleInvoiceId,
      publicity,
      expiryTime,
    };
    return this.uow.withTransaction(async (trx: Knex.Transaction) => {
      // Triggers `onPublicSharableLinkGenerating` event.
      await this.eventPublisher.emitAsync(
        events.saleInvoice.onPublicLinkGenerating,
        { ...commonEventPayload, trx },
      );
      const existing = await this.paymentLinkModel
        .query()
        .where({
          tenantId: tenant.id,
          resourceType: 'SaleInvoice',
          resourceId: foundInvoice.id,
        })
        .orderBy('id', 'asc')
        .first();

      const paymentLink = existing
        ? await this.paymentLinkModel
            .query()
            .patchAndFetchById(existing.id, { publicity, expiryAt })
        : await this.paymentLinkModel.query().insert({
            linkId: uuidv4() as string,
            publicity,
            expiryAt,
            resourceId: foundInvoice.id,
            resourceType: 'SaleInvoice',
            tenantId: tenant.id,
          });

      // Triggers `onPublicSharableLinkGenerated` event.
      await this.eventPublisher.emitAsync(
        events.saleInvoice.onPublicLinkGenerated,
        {
          ...commonEventPayload,
          paymentLink,
          trx,
        },
      );
      return this.transformer.transform(
        paymentLink,
        new GeneratePaymentLinkTransformer(),
        {
          baseUrl: this.configService.get('app.baseUrl'),
        },
      );
    });
  }
}
