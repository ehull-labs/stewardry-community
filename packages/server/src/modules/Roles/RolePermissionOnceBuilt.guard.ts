import { ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ClsService } from 'nestjs-cls';
import { TenantModelProxy } from '../System/models/TenantBaseModel';
import { TenancyContext } from '../Tenancy/TenancyContext.service';
import { TenantUser } from '../Tenancy/TenancyModels/models/TenantUser.model';
import { AuthorizationGuard } from './Authorization.guard';
import { PermissionGuard } from './Permission.guard';

/**
 * The role check, once there are roles to check. An organisation still being
 * set up has no database yet, and nobody in it but the person who signed up.
 */
@Injectable()
export class RolePermissionOnceBuiltGuard extends AuthorizationGuard {
  constructor(
    clsService: ClsService,
    @Inject(TenantUser.name)
    tenantUserModel: TenantModelProxy<typeof TenantUser>,
    private readonly tenancyContext: TenancyContext,
    private readonly reflector: Reflector,
  ) {
    super(clsService, tenantUserModel);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const tenant = await this.tenancyContext.getTenant();

    if (!tenant.seededAt) {
      return true;
    }
    await super.canActivate(context);

    return new PermissionGuard(this.reflector).canActivate(context);
  }
}
