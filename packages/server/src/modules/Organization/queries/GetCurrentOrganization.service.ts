import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { throwIfTenantNotExists } from '../Organization/_utils';
import { TenantModel } from '@/modules/System/models/TenantModel';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ClsService } from 'nestjs-cls';
import { ModelObject } from 'objection';
import { GetAttachmentPresignedUrl } from '@/modules/Attachments/GetAttachmentPresignedUrl';
import { TransformerInjectable } from '@/modules/Transformer/TransformerInjectable.service';
import { GetCurrentOrganizationTransformer } from './GetCurrentOrganization.transformer';
import { callerMayReadTaxIdentifiers } from '@/modules/Auth/scopes/TaxIdentifiersAccess';

@Injectable()
export class GetCurrentOrganizationService {
  constructor(
    private readonly tenancyContext: TenancyContext,
    private readonly getPresignedUrlService: GetAttachmentPresignedUrl,
    private readonly transformer: TransformerInjectable,
    private readonly configService: ConfigService,
    private readonly clsService: ClsService,
  ) {}

  /**
   * Retrieve the current organization metadata.
   * @returns {Promise<ITenant[]>}
   */
  async getCurrentOrganization(): Promise<ModelObject<TenantModel>> {
    const tenant = await this.tenancyContext
      .getTenant()
      .withGraphFetched('subscriptions')
      .withGraphFetched('metadata');

    throwIfTenantNotExists(tenant);

    const logoUri = tenant.metadata?.logoKey
      ? await this.getPresignedUrlService.getPresignedUrl(
          tenant.metadata.logoKey,
        )
      : null;

    return await this.transformer.transform(
      tenant,
      new GetCurrentOrganizationTransformer(),
      {
        logoUri,
        billingLaunchAvailable: Boolean(
          this.configService.get<boolean>('billingService.launchAvailable'),
        ),
        marketplaceStoreUrl: marketplaceStoreUrl(
          this.configService.get<string>('MARKETPLACE_STORE_URL'),
        ),
        // `organization:read` alone does not reach the tax identifiers.
        omitTaxIdentifiers: !callerMayReadTaxIdentifiers(this.clsService),
      },
    );
  }
}

/**
 * Where "Browse apps" leads: an outside marketplace, when one is configured.
 * Only an absolute http(s) url is passed on; anything else hides the link.
 * @param {string} raw - MARKETPLACE_STORE_URL.
 * @returns {string | null}
 */
export function marketplaceStoreUrl(raw: string | undefined): string | null {
  const value = (raw || '').trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:'
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}
