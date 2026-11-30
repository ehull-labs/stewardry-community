import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ApiScope } from '@/common/types/Scopes';
import { ScopeTier } from '@/common/types/ScopeTiers';
import { AppStatus } from '../Marketplace.types';

export class ScopeDescriptorDto {
  @ApiProperty({ example: 'invoices:read', description: 'The scope value' })
  scope: string;

  @ApiProperty({
    example: 'View your invoices',
    description: 'Consent screen label of the scope',
  })
  label: string;

  @ApiProperty({
    example: ScopeTier.Read,
    enum: ScopeTier,
    description:
      'Risk tier of the scope, served from the server so the review ledger ' +
      'and the consent screen never disagree about what is dangerous.',
  })
  tier: ScopeTier;

  @ApiProperty({
    example: [],
    isArray: true,
    enum: ApiScope,
    description:
      'The scopes this one grants without declaring them. A `*:write` scope ' +
      'implies its `*:read` counterpart, so a listing declaring both is ' +
      'asking for one permission rather than two.',
  })
  implies: string[];
}

export class MarketplaceAppResponseDto {
  @ApiProperty({ example: 1, description: 'The app id' })
  id: number;

  @ApiProperty({ example: 'acme-timesheets', description: 'Unique app slug' })
  slug: string;

  @ApiProperty({ example: 'Acme Timesheets', description: 'App display name' })
  name: string;

  @ApiProperty({ example: 'Acme Inc.', description: 'Publisher name' })
  publisherName: string;

  @ApiPropertyOptional({
    example: 'apps@acme.com',
    description: 'Publisher email',
  })
  publisherEmail?: string;

  @ApiPropertyOptional({ description: 'One line pitch of the app' })
  shortDescription?: string;

  @ApiPropertyOptional({ description: 'Full description of the app' })
  description?: string;

  @ApiPropertyOptional({ description: 'Absolute url of the app icon' })
  iconUrl?: string;

  @ApiPropertyOptional({ description: 'Marketing website of the app' })
  websiteUrl?: string;

  @ApiProperty({
    example: 'https://app.example.com/filing',
    required: false,
    description: "Where the app's own interface lives, if it publishes one.",
  })
  launchUrl?: string;

  @ApiPropertyOptional({ description: 'Support page of the app' })
  supportUrl?: string;

  @ApiProperty({
    example: false,
    description:
      'Whether an organisation needs a billing-service yes to use this app.',
  })
  requiresEntitlement: boolean;

  @ApiProperty({
    example: false,
    description: 'Whether a launch into this app names the user who opened it.',
  })
  launchIncludesUser: boolean;

  @ApiProperty({
    example: false,
    description:
      'Whether a launch into this app says if the person opening it may ' +
      "manage the organisation's apps.",
  })
  launchIncludesManage: boolean;

  @ApiProperty({
    example: ['invoices:read'],
    description: 'The raw scopes the app declared',
    isArray: true,
    type: String,
  })
  scopesRequested: string[];

  @ApiProperty({
    type: [ScopeDescriptorDto],
    description:
      'The declared scopes decorated with their consent screen labels',
  })
  scopes: ScopeDescriptorDto[];

  @ApiPropertyOptional({
    description: 'Endpoint the subscribed events are posted to',
  })
  webhookUrl?: string;

  @ApiPropertyOptional({
    description: 'The event names subscribed on every install',
    isArray: true,
    type: String,
  })
  webhookEvents?: string[];

  @ApiPropertyOptional({
    description: 'Where the user returns to after installing',
  })
  redirectUri?: string;

  @ApiPropertyOptional({
    description: "Where the platform posts each new installation's API key",
  })
  installUrl?: string;

  @ApiProperty({
    enum: AppStatus,
    example: AppStatus.Published,
    description: 'Lifecycle status of the app listing',
  })
  status: AppStatus;

  @ApiProperty({
    example: true,
    description: 'Whether the app is publicly listed',
  })
  isPublished: boolean;

  @ApiProperty({
    example: true,
    description:
      'Whether the app can be newly installed. Off sale, existing installations keep working.',
  })
  onSale: boolean;

  @ApiPropertyOptional({
    example: '£4 a month, then £1.50 per employee',
    description: 'A one-line price published by the app list, if any',
  })
  priceSummary?: string;

  @ApiPropertyOptional({
    description:
      'Date the app was last handed to a reviewer. The only honest source of ' +
      'queue age: the creation date is when the draft was started and the ' +
      'update date moves on any edit.',
  })
  submittedAt?: Date;

  @ApiPropertyOptional({ description: 'Date the app was reviewed at' })
  reviewedAt?: Date;

  @ApiPropertyOptional({ description: 'Date the app was published at' })
  publishedAt?: Date;

  @ApiPropertyOptional({ description: 'Formatted published at date' })
  publishedAtFormatted?: string;

  @ApiProperty({ description: 'Date the app listing was created at' })
  createdAt: Date;
}

class MarketplaceAppsPaginationDto {
  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 20 })
  pageSize: number;

  @ApiProperty({ example: 42 })
  total: number;
}

export class MarketplaceAppsListResponseDto {
  @ApiProperty({ type: [MarketplaceAppResponseDto] })
  data: MarketplaceAppResponseDto[];

  @ApiProperty({ type: MarketplaceAppsPaginationDto })
  pagination: MarketplaceAppsPaginationDto;
}
