import { Inject, Injectable } from '@nestjs/common';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { WebhookDelivery } from '../models/WebhookDelivery.model';
import { GetWebhookDeliveriesQueryDto } from '../dtos/GetWebhookDeliveriesQuery.dto';
import { DELIVERIES_DEFAULT_PAGE_SIZE } from '../Webhooks.constants';

@Injectable()
export class GetWebhookDeliveriesService {
  constructor(
    private readonly tenancyContext: TenancyContext,

    @Inject(WebhookDelivery.name)
    private readonly webhookDeliveryModel: typeof WebhookDelivery,
  ) {}

  /**
   * Retrieves the recent webhook deliveries of the current tenant, newest first.
   * The subscription filter is applied on top of the tenant filter, never
   * instead of it, so an id from the client cannot reach another tenant's rows.
   * @param {GetWebhookDeliveriesQueryDto} query - Paging and optional subscription filter.
   * @returns {Promise<{ data: Record<string, any>[]; pagination: { total: number; page: number; pageSize: number } }>}
   */
  public async getWebhookDeliveries(query: GetWebhookDeliveriesQueryDto) {
    const tenant = await this.tenancyContext.getTenant();

    // The global validation pipe validates but does not transform, so the query
    // params still arrive as strings.
    const page = Number(query.page ?? 1);
    const pageSize = Number(query.pageSize ?? DELIVERIES_DEFAULT_PAGE_SIZE);
    const pageIndex = Math.max(0, page - 1);

    const deliveriesQuery = this.webhookDeliveryModel
      .query()
      .where({ tenantId: tenant.id })
      .orderBy('createdAt', 'desc');

    if (query.subscriptionId) {
      deliveriesQuery.where('subscriptionId', Number(query.subscriptionId));
    }
    const result = await deliveriesQuery.page(pageIndex, pageSize);

    return {
      data: result.results.map((delivery) => delivery.toJSON()),
      pagination: {
        total: result.total,
        page,
        pageSize,
      },
    };
  }
}
