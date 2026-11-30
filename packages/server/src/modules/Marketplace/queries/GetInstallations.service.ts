import { Inject, Injectable } from '@nestjs/common';
import { TransformerInjectable } from '@/modules/Transformer/TransformerInjectable.service';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { AppInstallation } from '../models/AppInstallation.model';
import { AppInstallationTransformer } from './AppInstallation.transformer';

@Injectable()
export class GetInstallationsService {
  constructor(
    private readonly transformer: TransformerInjectable,
    private readonly tenancyContext: TenancyContext,

    @Inject(AppInstallation.name)
    private readonly appInstallationModel: typeof AppInstallation,
  ) {}

  /**
   * Retrieves the active app installations of the current tenant, with their
   * associated marketplace app graph-fetched.
   * The tenant is always resolved from the request context, never from input.
   * @returns {Promise<Record<string, any>>}
   */
  public async getInstallations() {
    const tenant = await this.tenancyContext.getTenant();

    const installations = await this.appInstallationModel
      .query()
      .where({ tenantId: tenant.id })
      .modify('active')
      .withGraphFetched('app')
      .orderBy('installedAt', 'desc');

    return this.transformer.transform(
      installations,
      new AppInstallationTransformer(),
    );
  }
}
