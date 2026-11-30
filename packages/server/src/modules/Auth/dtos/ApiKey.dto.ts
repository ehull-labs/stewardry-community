import { ApiProperty } from '@nestjs/swagger';
import { ApiScope } from '@/common/types/Scopes';
import { ScopeTier } from '@/common/types/ScopeTiers';

export class ApiKeyResponseDto {
  @ApiProperty({ example: 1, description: 'API key ID' })
  id: number;

  @ApiProperty({
    example: 'bc_1234567890abcdef',
    description:
      'The API key string. Only ever returned once, at generation time.',
  })
  key: string;
}

export class ApiKeyRevokeResponseDto {
  @ApiProperty({ example: 1, description: 'API key ID' })
  id: number;

  @ApiProperty({
    example: true,
    description: 'Whether the API key was revoked',
  })
  revoked: boolean;
}

export class ApiKeyRotateResponseDto {
  @ApiProperty({ example: 2, description: 'The successor API key ID' })
  id: number;

  @ApiProperty({
    example: 'bc_1234567890abcdef',
    description: 'The successor API key string. Only ever returned once, here.',
  })
  key: string;

  @ApiProperty({
    example: '2024-01-08T00:00:00.000Z',
    description: 'When the rotated key stops working',
  })
  previousKeyExpiresAt: Date;
}

export class ApiKeyListItemDto {
  @ApiProperty({ example: 1, description: 'API key ID' })
  id: number;

  @ApiProperty({ example: 'My API Key', description: 'API key name' })
  name?: string;

  @ApiProperty({
    example: 'bc_1234...',
    description: 'Non-secret lookup prefix of the API key token',
  })
  token: string;

  @ApiProperty({
    example: ['invoices:read', 'invoices:write'],
    required: false,
    isArray: true,
    enum: ApiScope,
    description:
      'Scopes granted to the API key. Null means the key is unscoped: no scope narrows it and it is bounded only by its owner permissions. An empty list grants nothing.',
  })
  scopes?: string[];

  @ApiProperty({
    example: 12,
    required: false,
    description: 'Marketplace app installation that owns the key, if any',
  })
  appInstallationId?: number;

  @ApiProperty({
    example: 'desktop',
    required: false,
    nullable: true,
    description:
      'The first-party client that minted the key, e.g. desktop. Null for keys created by hand.',
  })
  client?: string | null;

  @ApiProperty({
    example: '2024-01-01T00:00:00.000Z',
    description: 'Creation date',
  })
  createdAt: Date;

  @ApiProperty({
    example: '2024-12-31T23:59:59.000Z',
    required: false,
    description: 'Expiration date',
  })
  expiresAt?: Date;

  @ApiProperty({
    example: '2024-06-01T10:15:00.000Z',
    required: false,
    description: 'Last time the API key authenticated a request',
  })
  lastUsedAt?: Date;

  @ApiProperty({ example: false, description: 'Whether the key is revoked' })
  revoked: boolean;

  @ApiProperty({
    example: false,
    description: 'Whether the key has passed its expiry date',
  })
  expired: boolean;
}

export class ApiKeyListResponseDto {
  @ApiProperty({ type: [ApiKeyListItemDto] })
  data: ApiKeyListItemDto[];
}

export class ApiKeyUsageEntryDto {
  @ApiProperty({
    example: '2024-06-01T10:15:00.000Z',
    description: 'When the call was made',
  })
  at: string;

  @ApiProperty({ example: 'GET', description: 'HTTP method' })
  method: string;

  @ApiProperty({ example: '/api/sale-invoices', description: 'Route reached' })
  route: string;

  @ApiProperty({
    example: 403,
    description:
      'Response status. Failures are recorded too: a 403 here is an ' +
      'integration asking for something it was not granted.',
  })
  status: number;

  @ApiProperty({
    example: 'invoices:read customers:read',
    required: false,
    nullable: true,
    description:
      'The scopes the key held when the call was made, so a later change ' +
      'does not rewrite what a past call was allowed under. Null for an ' +
      'unscoped key.',
  })
  scope: string | null;
}

export class ApiScopeItemDto {
  @ApiProperty({
    example: 'invoices:read',
    enum: ApiScope,
    description: 'The scope value',
  })
  scope: string;

  @ApiProperty({
    example: 'View your invoices',
    description: 'Human-readable label shown on the consent screen',
  })
  label: string;

  @ApiProperty({
    example: ScopeTier.Read,
    enum: ScopeTier,
    description:
      'Risk tier of the scope. Served from the server so the tiering cannot ' +
      'rot in a client copy the day a scope is added: a new scope without a ' +
      'tier does not compile.',
  })
  tier: ScopeTier;

  @ApiProperty({
    example: [],
    isArray: true,
    enum: ApiScope,
    description:
      'The scopes this one grants without declaring them. A `*:write` scope ' +
      'implies its `*:read` counterpart, the same rule the scope gate ' +
      'enforces at request time, so a listing declaring both is asking for ' +
      'one permission rather than two.',
  })
  implies: string[];
}

export class CurrentApiKeyResponseDto {
  @ApiProperty({ example: 1, description: 'API key ID' })
  id: number;

  @ApiProperty({
    example: 'desktop',
    nullable: true,
    description:
      'The first-party client that minted the key, or null for a key a person made.',
  })
  client: string | null;

  @ApiProperty({
    example: ['invoices:read'],
    nullable: true,
    isArray: true,
    type: String,
    description: 'Scopes the key holds; null means it is unscoped.',
  })
  scopes: string[] | null;

  @ApiProperty({
    example: '2027-01-01T00:00:00.000Z',
    nullable: true,
    description: 'When the key expires, or null if it never does.',
  })
  expiresAt: Date | null;
}
