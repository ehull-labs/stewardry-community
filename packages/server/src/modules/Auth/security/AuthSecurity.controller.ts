import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Request,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { TenantAgnosticRoute } from '@/modules/Tenancy/TenancyGlobal.guard';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { AuthSecurityService } from './AuthSecurity.service';
import { AuthSigninService } from '../commands/AuthSignin.service';
import { PublicRoute } from '../guards/jwt.guard';
import { FirstPartySessionGuard } from '@/modules/Marketplace/FirstPartySession.guard';
import {
  NameDto,
  PasskeyOptionsDto,
  PasskeyVerifyDto,
  ReauthDto,
  RegistrationVerifyDto,
  TokenDto,
  TotpVerifyDto,
} from './AuthSecurity.dto';
import { AuthThrottle } from '../../App/AppThrottle.throttlers';
import { WithoutRolePermission } from '@/modules/Roles/WithoutRolePermission.decorator';

@Controller('/auth')
@ApiTags('Auth security')
@TenantAgnosticRoute()
@AuthThrottle()
@WithoutRolePermission("acts only on the signed-in person's own account")
export class AuthSecurityController {
  constructor(
    private readonly security: AuthSecurityService,
    private readonly tenancy: TenancyContext,
    private readonly signin: AuthSigninService,
  ) {}
  private async user() {
    return this.tenancy.getSystemUser();
  }
  private context(request: any) {
    return { ip: request.ip, userAgent: request.headers['user-agent'] };
  }
  @UseGuards(FirstPartySessionGuard)
  @Get('/security')
  async status() {
    return this.security.status(await this.user());
  }
  @UseGuards(FirstPartySessionGuard)
  @Post('/security/reauth')
  async reauth(@Body() body: ReauthDto) {
    return this.security.reauthenticate(
      await this.user(),
      body.password,
      body.code,
    );
  }
  @UseGuards(FirstPartySessionGuard)
  @Post('/security/passkeys/registration/options')
  async registrationOptions(@Body() body: TokenDto) {
    return this.security.registrationOptions(
      await this.user(),
      body.reauthToken,
    );
  }
  @UseGuards(FirstPartySessionGuard)
  @Post('/security/passkeys/registration/verify')
  async registrationVerify(
    @Body() body: RegistrationVerifyDto,
    @Request() request: any,
  ) {
    return this.security.verifyRegistration(
      await this.user(),
      body.challengeId,
      body.response,
      body.name ?? 'Passkey',
      this.context(request),
    );
  }
  @UseGuards(FirstPartySessionGuard)
  @Post('/security/passkeys/:id/rename')
  async rename(
    @Param('id') id: string,
    @Body() body: NameDto,
    @Request() request: any,
  ) {
    await this.security.renamePasskey(
      await this.user(),
      body.reauthToken,
      Number(id),
      body.name,
      this.context(request),
    );
    return { ok: true };
  }
  @UseGuards(FirstPartySessionGuard)
  @Delete('/security/passkeys/:id')
  async remove(
    @Param('id') id: string,
    @Body() body: TokenDto,
    @Request() request: any,
  ) {
    await this.security.removePasskey(
      await this.user(),
      body.reauthToken,
      Number(id),
      this.context(request),
    );
    return { ok: true };
  }
  @UseGuards(FirstPartySessionGuard)
  @Post('/security/totp/setup')
  async setupTotp(@Body() body: TokenDto) {
    return this.security.setupTotp(await this.user(), body.reauthToken);
  }
  @UseGuards(FirstPartySessionGuard)
  @Post('/security/totp/verify')
  async verifyTotp(@Body() body: TotpVerifyDto, @Request() request: any) {
    return this.security.confirmTotp(
      await this.user(),
      body.reauthToken,
      body.setupId,
      body.code,
      this.context(request),
    );
  }
  @UseGuards(FirstPartySessionGuard)
  @Post('/security/totp/disable')
  async disableTotp(@Body() body: TokenDto, @Request() request: any) {
    await this.security.disableTotp(
      await this.user(),
      body.reauthToken,
      this.context(request),
    );
    return { ok: true };
  }
  @UseGuards(FirstPartySessionGuard)
  @Post('/security/recovery-codes/regenerate')
  async regenerate(@Body() body: TokenDto, @Request() request: any) {
    return this.security.regenerateRecoveryCodes(
      await this.user(),
      body.reauthToken,
      this.context(request),
    );
  }
  @PublicRoute()
  @Post('/passkeys/authentication/options')
  async authenticationOptions(@Body() body: PasskeyOptionsDto) {
    return this.security.authenticationOptions(body.email);
  }
  @PublicRoute()
  @Post('/passkeys/authentication/verify')
  async authenticationVerify(
    @Body() body: PasskeyVerifyDto,
    @Request() request: any,
  ) {
    const user = await this.security.verifyAuthentication(
      body.challengeId,
      body.response,
      this.context(request),
    );
    const tenant = await this.signin.resolveSigninTenant(user);
    if (!tenant)
      throw new UnauthorizedException('No active workspace available.');
    await this.signin.prepareSigninTenant(tenant);
    return {
      accessToken: this.signin.signToken(user),
      organizationId: tenant.organizationId,
      tenantId: tenant.id,
      userId: user.id,
    };
  }
}
