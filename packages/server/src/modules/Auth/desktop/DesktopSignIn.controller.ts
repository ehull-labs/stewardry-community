import {
  Body,
  Controller,
  HttpCode,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiCommonHeaders } from '@/common/decorators/ApiCommonHeaders';
import { FirstPartySessionGuard } from '@/modules/Marketplace/FirstPartySession.guard';
import { TenantAgnosticRoute } from '@/modules/Tenancy/TenancyGlobal.guard';
import { PublicRoute } from '../guards/jwt.guard';
import { DesktopSignInService } from './DesktopSignIn.service';
import {
  DesktopAuthorizeDto,
  DesktopAuthorizeResponseDto,
  DesktopTokenDto,
  DesktopTokenResponseDto,
} from './DesktopSignIn.dto';
import { AuthThrottle } from '../../App/AppThrottle.throttlers';
import { WithoutRolePermission } from '@/modules/Roles/WithoutRolePermission.decorator';

@Controller('desktop/sign-in')
@ApiTags('Desktop sign-in')
@AuthThrottle()
export class DesktopSignInController {
  constructor(private readonly desktop: DesktopSignInService) {}

  private context(request: any) {
    return { ip: request.ip, userAgent: request.headers['user-agent'] };
  }

  @Post('authorize')
  @WithoutRolePermission("acts only on the signed-in person's own account")
  @HttpCode(200)
  @UseGuards(FirstPartySessionGuard)
  @ApiCommonHeaders()
  @ApiOperation({
    summary:
      'Allows the desktop app on a device: a one-time code for the ' +
      "desktop's loopback address. Signed-in people only, never API keys.",
  })
  @ApiResponse({ status: 200, type: DesktopAuthorizeResponseDto })
  @ApiResponse({ status: 403, description: 'DESKTOP_NOT_IN_PLAN' })
  authorize(@Body() body: DesktopAuthorizeDto, @Request() request: any) {
    return this.desktop.authorize(body, this.context(request));
  }

  @Post('token')
  @HttpCode(200)
  @PublicRoute()
  @TenantAgnosticRoute()
  @ApiOperation({
    summary:
      "Trades the one-time code and its PKCE verifier for the device's key.",
  })
  @ApiResponse({ status: 200, type: DesktopTokenResponseDto })
  @ApiResponse({
    status: 400,
    description: 'The code has expired, was used, or does not match.',
  })
  token(@Body() body: DesktopTokenDto, @Request() request: any) {
    return this.desktop.redeem(body, this.context(request));
  }
}
