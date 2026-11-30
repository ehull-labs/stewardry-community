import { ClsService } from 'nestjs-cls';
import { Inject, Injectable } from '@nestjs/common';
import { PaymentLink } from './models/PaymentLink';
import { TenantModel } from '../System/models/TenantModel';
import { assertPaymentLinkAccessible } from './payment-link.utils';

/**
 * Resolves a payment link for the public payment page, which anyone holding
 * the link may open without signing in.
 *
 * The link is found across organisations by its id, checked (it must have
 * been shared and not have expired) and the request is then switched to the
 * organisation that owns it, so tenant models read that organisation's books.
 *
 * The caller's own organisation is never consulted: these routes are public,
 * and an `organization-id` header on an anonymous request is just a claim.
 * Only a shared link resolves here.
 */
@Injectable()
export class PaymentLinkResolver {
  constructor(
    private readonly clsService: ClsService,

    @Inject(PaymentLink.name)
    private readonly paymentLinkModel: typeof PaymentLink,

    @Inject(TenantModel.name)
    private readonly systemTenantModel: typeof TenantModel,
  ) {}

  async resolveInvoiceLink(linkId: string): Promise<PaymentLink> {
    const paymentLink = await this.paymentLinkModel
      .query()
      .findOne('linkId', linkId)
      .where('resourceType', 'SaleInvoice')
      .throwIfNotFound();

    const tenant = await this.systemTenantModel
      .query()
      .findById(paymentLink.tenantId)
      .throwIfNotFound();

    assertPaymentLinkAccessible(paymentLink, tenant.organizationId, undefined);
    this.clsService.set('organizationId', tenant.organizationId);

    return paymentLink;
  }
}
