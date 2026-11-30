import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiCommonHeaders } from '@/common/decorators/ApiCommonHeaders';
import { ScopeExempt } from './scopes/ScopeExempt.decorator';
import { CurrentApiKeyResponseDto } from './dtos/ApiKey.dto';
import { GetCurrentApiKeyService } from './queries/GetCurrentApiKey.service';
import { WithoutRolePermission } from '@/modules/Roles/WithoutRolePermission.decorator';

/**
 * The one key route an API key may call: describing itself. Kept apart from
 * key management, which refuses API keys outright.
 */
@Controller('api-keys')
@ApiTags('Api keys')
@ApiCommonHeaders()
export class AuthApiKeyCurrentController {
  constructor(private readonly getCurrentApiKey: GetCurrentApiKeyService) {}

  @Get('current')
  @WithoutRolePermission("acts only on the signed-in person's own account")
  @ScopeExempt(
    'a key describing itself; the key comes from the credential, never a parameter',
  )
  @ApiOperation({ summary: 'Describe the API key making this request' })
  @ApiResponse({ status: 200, type: CurrentApiKeyResponseDto })
  @ApiResponse({
    status: 404,
    description: 'The request was not made with an API key.',
  })
  async current() {
    return this.getCurrentApiKey.getCurrentApiKey();
  }
}
