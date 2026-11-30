import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { InstallationStatus } from '../Marketplace.types';
import {
  MarketplaceAppResponseDto,
  ScopeDescriptorDto,
} from './MarketplaceAppResponse.dto';

export class AppInstallationResponseDto {
  @ApiProperty({ example: 1, description: 'The installation id' })
  id: number;

  @ApiProperty({ example: 1, description: 'The installed app id' })
  appId: number;

  @ApiProperty({
    example: ['invoices:read'],
    description: 'The raw scopes granted at consent time',
    isArray: true,
    type: String,
  })
  scopesGranted: string[];

  @ApiProperty({
    type: [ScopeDescriptorDto],
    description:
      'The granted scopes decorated with their consent screen labels',
  })
  scopes: ScopeDescriptorDto[];

  @ApiProperty({
    type: [ScopeDescriptorDto],
    description:
      'What the listing has added since this organisation last consented, ' +
      'awaiting approval (POST /marketplace/installations/:id/approve-scopes). ' +
      'Usually empty.',
  })
  pendingScopes: ScopeDescriptorDto[];

  @ApiProperty({
    enum: InstallationStatus,
    example: InstallationStatus.Active,
    description: 'Lifecycle status of the installation',
  })
  status: InstallationStatus;

  @ApiProperty({
    example: true,
    description: 'Whether the installation is live',
  })
  isActive: boolean;

  @ApiProperty({ description: 'Date the app was installed at' })
  installedAt: Date;

  @ApiPropertyOptional({ description: 'Formatted installed at date' })
  installedAtFormatted?: string;

  @ApiPropertyOptional({ description: 'Date the app was uninstalled at' })
  uninstalledAt?: Date;

  @ApiPropertyOptional({
    type: MarketplaceAppResponseDto,
    description: 'The installed marketplace app',
  })
  app?: MarketplaceAppResponseDto;
}

export class InstallAppResponseDto {
  @ApiProperty({
    type: AppInstallationResponseDto,
    description: 'The created installation',
  })
  installation: AppInstallationResponseDto;

  @ApiProperty({
    description:
      'The minted API key. The plaintext key is returned exactly once, it can never be read again.',
    example: { id: 12, key: 'bc_1234567890abcdef' },
  })
  apiKey: {
    id: number;
    key: string;
  };

  @ApiProperty({
    description:
      'Whether the key was also handed straight to the app at its install url.',
    example: true,
  })
  keyDelivered: boolean;

  @ApiPropertyOptional({
    description:
      "Why the key couldn't be handed to the app, when it declares an install url.",
  })
  keyDeliveryProblem?: string;
}

export class UninstallAppResponseDto {
  @ApiProperty({ example: 1, description: 'The uninstalled installation id' })
  id: number;

  @ApiProperty({
    example: true,
    description: 'Whether the app was uninstalled',
  })
  uninstalled: boolean;

  @ApiProperty({ example: 1, description: 'Count of the revoked API keys' })
  revokedApiKeys: number;

  @ApiProperty({
    example: 3,
    description: 'Count of the deleted webhook subscriptions',
  })
  deletedWebhookSubscriptions: number;
}
