import { Inject, Injectable } from '@nestjs/common';
import { CommonOrganizationBrandingAttributes } from '../types';
import { TenancyContext } from '../../Tenancy/TenancyContext.service';
import { GetAttachmentPresignedUrl } from '@/modules/Attachments/GetAttachmentPresignedUrl';
import { SETTINGS_PROVIDER } from '@/modules/Settings/Settings.types';
import { SettingsStore } from '@/modules/Settings/SettingsStore';
import {
  PAYMENT_DETAILS_SETTINGS,
  paymentDetailsFromSettings,
} from '@/modules/SaleInvoices/PaymentDetails';

@Injectable()
export class GetOrganizationBrandingAttributesService {
  constructor(
    private readonly tenancyContext: TenancyContext,
    private readonly getPresignedUrlService: GetAttachmentPresignedUrl,
    @Inject(SETTINGS_PROVIDER)
    private readonly settingsStore: () => SettingsStore,
  ) {}

  /**
   * Retrieves the given organization branding attributes initial state.
   * @returns {Promise<CommonOrganizationBrandingAttributes>}
   */
  public async execute(): Promise<CommonOrganizationBrandingAttributes> {
    const tenant = await this.tenancyContext.getTenant(true);
    const tenantMetadata = tenant.metadata;

    // The legal name, and "trading as" the trading name when there is one.
    const companyName = tenantMetadata?.documentName;
    const primaryColor = tenantMetadata?.primaryColor;
    const companyLogoKey = tenantMetadata?.logoKey;
    const companyAddress = tenantMetadata?.addressTextFormatted;
    // Decides an invoice's default document title, "VAT Invoice" or "Invoice".
    const vatRegistered = !!tenantMetadata?.vatRegistered;

    const settings = await this.settingsStore();
    const paymentDetails = paymentDetailsFromSettings((key) =>
      settings.get({ group: PAYMENT_DETAILS_SETTINGS.group, key }),
    );

    let companyLogoUri: string | null = null;
    if (companyLogoKey) {
      try {
        companyLogoUri =
          await this.getPresignedUrlService.getPresignedUrl(companyLogoKey);
      } catch {
        companyLogoUri = null;
      }
    }

    return {
      companyName,
      companyAddress,
      companyLogoUri: companyLogoUri ?? undefined,
      companyLogoKey,
      primaryColor,
      vatRegistered,
      paymentDetails,
    };
  }
}
