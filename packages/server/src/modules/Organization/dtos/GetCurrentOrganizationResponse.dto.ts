import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BUSINESS_TYPES, BusinessType } from '../BusinessType';

export class OrganizationMetadataResponseDto {
  @ApiProperty({
    description: 'Internal numeric ID of the metadata',
    example: 1,
  })
  id: number;

  @ApiProperty({
    description: 'Tenant ID associated with the organization',
    example: 101,
  })
  tenantId: number;

  @ApiProperty({
    description: 'Name of the organization',
    example: 'Acme Inc.',
  })
  name: string;

  @ApiPropertyOptional({
    description: 'Industry of the organization',
    example: 'Technology',
  })
  industry: string;

  @ApiProperty({ description: 'Location of the organization', example: 'US' })
  location: string;

  @ApiProperty({
    description: 'Base currency in ISO 4217 format',
    example: 'USD',
  })
  baseCurrency: string;

  @ApiProperty({
    description: 'Language/locale of the organization',
    example: 'en-US',
  })
  language: string;

  @ApiProperty({
    description: 'Timezone of the organization',
    example: 'America/New_York',
  })
  timezone: string;

  @ApiProperty({
    description: 'Date format used by the organization',
    example: 'MM/DD/YYYY',
  })
  dateFormat: string;

  @ApiProperty({
    description: 'Fiscal year of the organization',
    example: 'January',
  })
  fiscalYear: string;

  @ApiProperty({
    description:
      'Day of the fiscal year month the financial year starts on, 1 to 31',
    example: 6,
  })
  fiscalYearStartDay: number;

  @ApiPropertyOptional({
    description:
      'Tax identification number. Left out for an API key without the company_tax_identifiers:read scope.',
    example: '12-3456789',
    nullable: true,
  })
  taxNumber: string;

  @ApiPropertyOptional({
    description:
      'Legal form of the business (GB organisations only); null until chosen, and always null outside Great Britain.',
    enum: BUSINESS_TYPES,
    nullable: true,
  })
  businessType?: BusinessType | null;

  @ApiPropertyOptional({
    description:
      'The name the business trades under instead of its legal name, if any',
    example: 'Smith Plumbing',
    nullable: true,
  })
  tradingName?: string | null;

  @ApiProperty({
    description:
      'Whether the business is VAT registered. It can be without a VAT number, before HMRC has issued one.',
    example: true,
  })
  vatRegistered: boolean;

  @ApiPropertyOptional({
    description:
      'Companies House registration number (UK organisations). Left out for an API key without the company_tax_identifiers:read scope.',
    example: '13766118',
  })
  companyNumber?: string;

  @ApiPropertyOptional({
    description:
      'Unique Taxpayer Reference (UK organisations). Left out for an API key without the company_tax_identifiers:read scope.',
    example: '1234567890',
  })
  utr?: string;

  @ApiPropertyOptional({
    description:
      'Where client replies to business emails go; empty sends them to the user who sent the email',
    example: 'accounts@acme.example',
    nullable: true,
  })
  replyToEmail?: string | null;

  @ApiPropertyOptional({
    description:
      'VAT registration number (GB format). Left out for an API key without the company_tax_identifiers:read scope.',
    example: 'GB123456789',
    nullable: true,
  })
  vatNumber?: string;

  @ApiPropertyOptional({
    description: 'VAT accounting scheme',
    enum: ['standard', 'flat_rate', 'cash'],
    nullable: true,
  })
  vatScheme?: string;

  @ApiPropertyOptional({
    description: 'The months the VAT quarters end in, or monthly returns',
    enum: ['jan_apr_jul_oct', 'feb_may_aug_nov', 'mar_jun_sep_dec', 'monthly'],
    nullable: true,
  })
  vatQuarterPattern?: string;

  @ApiPropertyOptional({
    description: 'Primary brand color in hex format',
    example: '#4285F4',
    nullable: true,
  })
  primaryColor: string;

  @ApiPropertyOptional({
    description: 'Logo file key reference',
    example: 'organizations/acme-logo-123456.png',
    nullable: true,
  })
  logoKey: string;

  @ApiPropertyOptional({
    description: 'Logo URL (presigned or public) for display',
    example: 'https://...',
    nullable: true,
  })
  logoUri: string;

  @ApiPropertyOptional({
    description: 'Organization address details',
    example: '123 Main St, New York, NY',
    nullable: true,
  })
  address: string;
}

export class GetCurrentOrganizationResponseDto {
  @ApiProperty({
    description: 'Internal numeric ID of the organization',
    example: 1,
  })
  id: number;

  @ApiProperty({
    description: 'Unique string identifier for the organization',
    example: 'org_123456',
  })
  organizationId: string;

  @ApiProperty({
    description: 'Date when the organization was initialized',
    example: '2024-01-01T00:00:00.000Z',
  })
  initializedAt: Date;

  @ApiProperty({
    description: 'Date when the organization was seeded',
    example: '2024-01-01T01:00:00.000Z',
  })
  seededAt: Date;

  @ApiProperty({
    description: 'Date when the organization was built',
    example: '2024-01-01T02:00:00.000Z',
  })
  builtAt: Date;

  @ApiPropertyOptional({
    description: 'Database batch identifier, if any',
    example: 'batch_001',
    nullable: true,
  })
  databaseBatch: null | string;

  @ApiProperty({
    description: 'Organization metadata',
    type: () => OrganizationMetadataResponseDto,
  })
  metadata: OrganizationMetadataResponseDto;

  @ApiProperty({
    description:
      'Whether the deployment can open a billing service for this organization',
    example: false,
  })
  billingLaunchAvailable: boolean;

  @ApiProperty({
    description:
      'Where "Browse apps" leads (MARKETPLACE_STORE_URL), or null to hide it',
    example: 'https://marketplace.example.com/',
    nullable: true,
    type: String,
  })
  marketplaceStoreUrl: string | null;

  @ApiProperty({
    description: 'Whether the organization is ready',
    example: true,
  })
  isReady: boolean;

  @ApiProperty({
    description: 'Whether a build process is currently running',
    example: false,
  })
  isBuildRunning: boolean;

  @ApiProperty({
    description: 'Whether an upgrade process is currently running',
    example: false,
  })
  isUpgradeRunning: boolean;
}
