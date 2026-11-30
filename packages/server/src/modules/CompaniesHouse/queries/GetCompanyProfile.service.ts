import { Inject, Injectable } from '@nestjs/common';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { OrganizationCompanyProfile } from '@/modules/System/models/OrganizationCompanyProfileModel';
import { TenantMetadata } from '@/modules/System/models/TenantMetadataModel';
import { CompanyProfileResponse } from '../CompanyProfile.types';

/**
 * The organisation's company record, as everything else should read it.
 *
 * This is the single answer: apps do not each keep a copy and reconcile them
 * later, they ask here. The response says what the register confirmed, what a
 * person changed, and when the register was last asked, so a consumer can act
 * on the values and judge their age without a second call.
 */
@Injectable()
export class GetCompanyProfileService {
  constructor(
    private readonly tenancyContext: TenancyContext,
    @Inject(OrganizationCompanyProfile.name)
    private readonly profileModel: typeof OrganizationCompanyProfile,
  ) {}

  /**
   * @returns {Promise<CompanyProfileResponse | null>} Null when this
   *   organisation has never been verified against the register.
   */
  public async execute(): Promise<CompanyProfileResponse | null> {
    const tenant = await this.tenancyContext.getTenant();
    const profile = await this.profileModel
      .query()
      .findOne({ tenantId: tenant.id });

    if (!profile) return null;

    return {
      effective: profile.effective,
      verified: profile.verifiedValues,
      provenance: {
        source: profile.source === 'user' ? 'user' : 'companies_house',
        fetchedAt: profile.fetchedAt
          ? new Date(profile.fetchedAt).toISOString()
          : null,
        overriddenFields: profile.overriddenFields,
      },
    };
  }

  /**
   * The tax reference, separately.
   *
   * Kept out of the profile response on purpose: the register cannot confirm
   * it, and an app reading a company's public details has no business seeing
   * it. Reaching this requires its own scope. The VAT registration sits
   * here for the same reason, and the company number and tax number come
   * along so an app holding this scope reads every identifier that the
   * current organisation response keeps from `organization:read` alone.
   * @returns The tax references, always marked user-provided.
   */
  public async taxIdentifiers(): Promise<{
    utr: string | null;
    vatNumber: string | null;
    companyNumber: string | null;
    taxNumber: string | null;
    vatScheme: string | null;
    vatQuarterPattern: string | null;
    source: 'user';
  }> {
    const tenant = await this.tenancyContext.getTenant(true);
    const metadata = tenant?.metadata as TenantMetadata | undefined;

    return {
      utr: metadata?.utr ?? null,
      vatNumber: metadata?.vatNumber ?? null,
      companyNumber: metadata?.companyNumber ?? null,
      taxNumber: metadata?.taxNumber ?? null,
      vatScheme: metadata?.vatScheme ?? null,
      vatQuarterPattern: metadata?.vatQuarterPattern ?? null,
      // Always. Companies House does not publish it, so whatever is here was
      // typed by somebody and must not be presented as verified.
      source: 'user',
    };
  }
}
