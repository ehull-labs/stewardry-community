import { Inject, Injectable } from '@nestjs/common';
import { camelToSnake } from '@/common/interceptors/serialize.interceptor';
import { OrganizationPlanRecord } from '@/modules/System/models/OrganizationPlanRecord.model';
import { PlanEntitlementsService } from '@/modules/PlanEntitlements/PlanEntitlements.service';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { AppEntitlementService } from '@/modules/Marketplace/commands/AppEntitlement.service';
import { SetPlanRecordDto } from '../dtos/PlanRecord.dto';

/**
 * Stores the plan record the billing service sends, replacing whatever was
 * there, and makes every server process forget its cached copy, and its
 * cached app answers for the organisation, straight away.
 */
@Injectable()
export class SetPlanRecordService {
  constructor(
    private readonly tenancyContext: TenancyContext,
    private readonly planEntitlements: PlanEntitlementsService,
    private readonly appEntitlement: AppEntitlementService,
    @Inject(OrganizationPlanRecord.name)
    private readonly planRecordModel: typeof OrganizationPlanRecord,
  ) {}

  public async setPlanRecord(
    dto: SetPlanRecordDto,
  ): Promise<OrganizationPlanRecord> {
    const tenant = await this.tenancyContext.getTenant();
    const row = {
      tenantId: tenant.id,
      planCode: dto.planCode,
      features: [...new Set(dto.features)],
      // The request pipeline camelCased the limit names; store them as sent.
      limits: camelToSnake({ ...dto.limits }),
      uncountedRoles: dto.uncountedRoles ?? [],
    };
    const existing = await this.planRecordModel
      .query()
      .findOne({ tenantId: tenant.id });

    if (existing) {
      await this.planRecordModel.query().patchAndFetchById(existing.id, row);
    } else {
      await this.planRecordModel.query().insert(row);
    }
    this.planEntitlements.forget(tenant.id);
    this.appEntitlement.forgetOrganization(tenant.organizationId);

    return this.planRecordModel.query().findOne({ tenantId: tenant.id });
  }
}
