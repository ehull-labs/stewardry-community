import {
  BadRequestException,
  Controller,
  Post,
  Param,
  Get,
  Put,
  Body,
  UseGuards,
} from '@nestjs/common';
import { GenerateApiKey } from './commands/GenerateApiKey.service';
import { GetApiKeysService } from './queries/GetApiKeys.service';
import { FirstPartySessionGuard } from '@/modules/Marketplace/FirstPartySession.guard';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiExtraModels,
  getSchemaPath,
  ApiBody,
  ApiProperty,
} from '@nestjs/swagger';
import { ApiCommonHeaders } from '@/common/decorators/ApiCommonHeaders';
import {
  ApiKeyResponseDto,
  ApiKeyRevokeResponseDto,
  ApiKeyListResponseDto,
  ApiKeyListItemDto,
  ApiKeyRotateResponseDto,
  ApiKeyUsageEntryDto,
  ApiScopeItemDto,
} from './dtos/ApiKey.dto';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsOptional } from '@/common/decorators/Validators';
import {
  ALL_API_SCOPES,
  API_SCOPE_LABELS,
  ApiScope,
} from '@/common/types/Scopes';
import { SCOPE_TIERS, getImpliedScopes } from '@/common/types/ScopeTiers';
import { API_KEY_CLIENTS } from '@/modules/PlanEntitlements/PlanEntitlements.service';

class GenerateApiKeyDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  @ApiProperty({
    description: 'Optional name for the API key',
    required: false,
    example: 'My API Key',
  })
  name?: string;

  @IsOptional()
  @IsArray()
  @IsIn(ALL_API_SCOPES, { each: true })
  @ApiProperty({
    description:
      'Scopes granted to the API key. Required unless `fullAccess` is set: a ' +
      'key that names no scope is bounded only by its owner permissions, and ' +
      'that has to be asked for rather than arrived at by omission.',
    required: false,
    isArray: true,
    enum: ApiScope,
    example: [ApiScope.InvoicesRead, ApiScope.CustomersRead],
  })
  scopes?: string[];

  @IsOptional()
  @IsBoolean()
  @ApiProperty({
    description:
      'Mint an unscoped key, one no scope narrows. Mutually exclusive with ' +
      '`scopes`, and never the default — the caller has to say it.',
    required: false,
  })
  fullAccess?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  @ApiProperty({
    description:
      'Days until the key expires. Omitted means it never expires, which the ' +
      'first-party UI asks the user to choose rather than assume.',
    required: false,
    example: 90,
  })
  expiresInDays?: number;

  @IsOptional()
  @IsIn(API_KEY_CLIENTS)
  @ApiProperty({
    description:
      'The first-party client asking for the key. A `desktop` key is refused, ' +
      "now and on every later request, while the organisation's plan doesn't " +
      'include the desktop app (403 DESKTOP_NOT_IN_PLAN).',
    required: false,
    enum: API_KEY_CLIENTS,
  })
  client?: string;
}

class RotateApiKeyDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(90)
  @ApiProperty({
    description:
      'Days the rotated key keeps working, so requests in flight and a ' +
      'partner mid-redeploy are not cut off. Zero retires it immediately.',
    required: false,
    example: 7,
  })
  graceDays?: number;
}

// Key management is a first-party-only surface: an API key that could reach
// `generate` would mint itself an unscoped sibling and escape its scope grant,
// and one that could reach `revoke` could kill another integration's key.
@Controller('api-keys')
@ApiTags('Api keys')
@UseGuards(FirstPartySessionGuard)
@ApiCommonHeaders()
@ApiExtraModels(
  ApiKeyResponseDto,
  ApiKeyRevokeResponseDto,
  ApiKeyRotateResponseDto,
  ApiKeyListResponseDto,
  ApiKeyUsageEntryDto,
  ApiScopeItemDto,
)
export class AuthApiKeysController {
  constructor(
    private readonly getApiKeysService: GetApiKeysService,
    private readonly generateApiKeyService: GenerateApiKey,
  ) {}

  @Post('generate')
  @ApiOperation({ summary: 'Generate a new API key' })
  @ApiBody({ type: GenerateApiKeyDto })
  @ApiResponse({
    status: 201,
    description: 'The generated API key',
    type: ApiKeyResponseDto,
  })
  @ApiResponse({
    status: 403,
    description:
      "FEATURE_NOT_IN_PLAN with `{ feature: 'api' }`: the organisation's plan doesn't include API access (plain keys only; desktop keys answer DESKTOP_NOT_IN_PLAN)",
  })
  async generate(@Body() body: GenerateApiKeyDto) {
    // Unrestricted is a choice, not a default. Before this, omitting `scopes`
    // silently minted a key no scope narrowed, which is what every key the
    // webapp created turned out to be.
    if (body.fullAccess && body.scopes?.length) {
      throw new BadRequestException(
        'Pass either scopes or fullAccess, not both.',
      );
    }
    if (!body.fullAccess && !body.scopes?.length) {
      throw new BadRequestException(
        'An API key must name the scopes it needs, or ask for fullAccess explicitly.',
      );
    }
    return this.generateApiKeyService.generate(body.name, {
      scopes: body.fullAccess ? null : body.scopes,
      expiresAt: body.expiresInDays
        ? new Date(Date.now() + body.expiresInDays * 24 * 60 * 60 * 1000)
        : undefined,
      client: body.client ?? null,
    });
  }

  @Post(':id/rotate')
  @ApiOperation({ summary: 'Rotate an API key, issuing a successor' })
  @ApiParam({ name: 'id', type: Number, description: 'API key ID' })
  @ApiResponse({
    status: 201,
    description:
      'The successor key, and when the rotated key stops working. The ' +
      'plaintext key is only ever returned here.',
    type: ApiKeyRotateResponseDto,
  })
  @ApiResponse({
    status: 403,
    description:
      "FEATURE_NOT_IN_PLAN with `{ feature: 'api' }`: the organisation's plan doesn't include API access (plain keys only; desktop keys answer DESKTOP_NOT_IN_PLAN)",
  })
  async rotate(@Param('id') id: number, @Body() body: RotateApiKeyDto) {
    return this.generateApiKeyService.rotate(id, body.graceDays);
  }

  @Put(':id/revoke')
  @ApiOperation({ summary: 'Revoke an API key' })
  @ApiParam({ name: 'id', type: Number, description: 'API key ID' })
  @ApiResponse({
    status: 200,
    description: 'API key revoked',
    type: ApiKeyRevokeResponseDto,
  })
  async revoke(@Param('id') id: number) {
    return this.generateApiKeyService.revoke(id);
  }

  /**
   * Catalogue of the scopes an API key may be granted, for the key, consent
   * and app review screens. Declared before the index route so it is never
   * shadowed by it. Requires authentication only, no special permission.
   *
   * Each descriptor carries its risk tier and what it implies, so both stay
   * server-owned: a webapp copy of the tier table silently rots the day a
   * scope is added, whereas `SCOPE_TIERS` will not compile without one.
   */
  @Get('scopes')
  @ApiOperation({ summary: 'Get the catalogue of the available API scopes' })
  @ApiResponse({
    status: 200,
    description: 'List of the available API scopes',
    schema: {
      type: 'array',
      items: {
        $ref: getSchemaPath(ApiScopeItemDto),
      },
    },
  })
  getApiScopes(): ApiScopeItemDto[] {
    return ALL_API_SCOPES.map((scope) => ({
      scope,
      label: API_SCOPE_LABELS[scope],
      tier: SCOPE_TIERS[scope],
      implies: getImpliedScopes(scope),
    }));
  }

  /**
   * Recent calls made with one key. Declared before the index route for the
   * same reason `scopes` is: a path segment must never be shadowed by it.
   */
  @Get(':id/usage')
  @ApiOperation({ summary: 'Get the recent calls made with an API key' })
  @ApiParam({ name: 'id', type: Number, description: 'API key ID' })
  @ApiResponse({
    status: 200,
    description: 'The most recent calls, newest first',
    schema: {
      type: 'array',
      items: { $ref: getSchemaPath(ApiKeyUsageEntryDto) },
    },
  })
  async getApiKeyUsage(@Param('id') id: number) {
    return this.getApiKeysService.getApiKeyUsage(Number(id));
  }

  @Get()
  @ApiOperation({ summary: 'Get all API keys for the current tenant' })
  @ApiResponse({
    status: 200,
    description: 'List of API keys',
    schema: {
      type: 'array',
      items: {
        $ref: getSchemaPath(ApiKeyListItemDto),
      },
    },
  })
  async getApiKeys() {
    const data = await this.getApiKeysService.getApiKeys();
    return data;
  }
}
