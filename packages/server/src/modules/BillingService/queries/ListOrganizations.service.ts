import { Inject, Injectable } from '@nestjs/common';
import { TenantModel } from '@/modules/System/models/TenantModel';
import { UserTenant } from '@/modules/System/models/UserTenant.model';
import { ListOrganizationsQueryDto } from '../dtos/ListOrganizationsQuery.dto';

const DEFAULT_PAGE_SIZE = 100;

/**
 * Every organisation on this core, oldest first, so a billing service can
 * import the ones that predate it. Ordered by id, so a new organisation lands
 * on the last page and never shifts the pages already read.
 */
@Injectable()
export class ListOrganizationsService {
  constructor(
    @Inject(TenantModel.name)
    private readonly tenantModel: typeof TenantModel,
    @Inject(UserTenant.name)
    private readonly userTenantModel: typeof UserTenant,
  ) {}

  public async list({ page = 1, pageSize }: ListOrganizationsQueryDto) {
    const size = pageSize ?? DEFAULT_PAGE_SIZE;
    const { results, total } = await this.tenantModel
      .query()
      .withGraphFetched('metadata')
      .orderBy('id', 'asc')
      .page(page - 1, size);

    const owners = await this.userTenantModel
      .query()
      .whereIn(
        'tenantId',
        results.map((tenant) => tenant.id),
      )
      .where('role', 'owner');
    const ownerOf = new Map(
      owners.map((owner) => [owner.tenantId, owner.userId]),
    );

    return {
      organizations: results.map((tenant) => ({
        organizationId: tenant.organizationId,
        tenantId: tenant.id,
        name: tenant.metadata?.name ?? null,
        ownerUserId: ownerOf.get(tenant.id) ?? null,
        builtAt: tenant.builtAt ?? null,
        archivedAt: tenant.archivedAt ?? null,
        createdAt: (tenant as any).createdAt ?? null,
      })),
      pagination: { page, pageSize: size, total },
    };
  }
}
