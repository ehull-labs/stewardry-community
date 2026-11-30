import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import {
  ApiExtraModels,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ApiCommonHeaders } from '@/common/decorators/ApiCommonHeaders';
import { ApiScope } from '@/common/types/Scopes';
import { RequireScope } from '@/modules/Auth/scopes/RequireScope.decorator';
import { AppEntitlementExempt } from '@/modules/Auth/api-key/AppEntitlementExempt.decorator';
import { ScopeExempt } from '@/modules/Auth/scopes/ScopeExempt.decorator';
import { ScopeGuard } from '@/modules/Auth/scopes/Scope.guard';
import { MarketplaceApplication } from './Marketplace.application';
import { FirstPartySessionGuard } from './FirstPartySession.guard';
import { NotAnAppKeyGuard } from './NotAnAppKey.guard';
import { GetMarketplaceAppsQueryDto } from './dtos/GetMarketplaceAppsQuery.dto';
import { InstallAppDto } from './dtos/InstallApp.dto';
import { ReportAppBuildDto } from './dtos/ReportAppBuild.dto';
import {
  MarketplaceAppResponseDto,
  MarketplaceAppsListResponseDto,
  ScopeDescriptorDto,
} from './dtos/MarketplaceAppResponse.dto';
import {
  AppInstallationResponseDto,
  InstallAppResponseDto,
  UninstallAppResponseDto,
} from './dtos/AppInstallationResponse.dto';
import { RequireRolePermission } from '@/modules/Roles/RequirePermission.decorator';
import { AbilitySubject } from '@/modules/Roles/Roles.types';
import { WithoutRolePermission } from '@/modules/Roles/WithoutRolePermission.decorator';

/**
 * The marketplace surface is reachable by both first-party sessions and API
 * keys, since `MixedAuthGuard` authenticates the whole app. `ScopeGuard`
 * narrows what api-key traffic may read here, and the routes that manage
 * listings or installations — the ones that mint and revoke credentials —
 * refuse api-key traffic outright through `FirstPartySessionGuard`.
 *
 * Listings come from the app list or `marketplace:apps:import`; publishing and
 * reviewing them happens in the catalogue provider, not here.
 */
@Controller('marketplace')
@ApiTags('Marketplace')
@ApiCommonHeaders()
@UseGuards(ScopeGuard)
@ApiExtraModels(
  ScopeDescriptorDto,
  MarketplaceAppResponseDto,
  MarketplaceAppsListResponseDto,
  AppInstallationResponseDto,
  InstallAppResponseDto,
  UninstallAppResponseDto,
)
export class MarketplaceController {
  constructor(
    private readonly marketplaceApplication: MarketplaceApplication,
  ) {}

  @Get('apps')
  @WithoutRolePermission('the public app catalogue')
  @RequireScope(ApiScope.OrganizationRead)
  @ApiOperation({
    summary: 'Retrieves the published marketplace apps directory.',
  })
  @ApiResponse({
    status: 200,
    description: 'The paginated list of the published apps.',
    type: MarketplaceAppsListResponseDto,
  })
  getMarketplaceApps(@Query() query: GetMarketplaceAppsQueryDto) {
    return this.marketplaceApplication.getMarketplaceApps(query);
  }

  @Get('installations')
  @WithoutRolePermission(
    'installed apps every member can launch; managing them needs Preferences Mutate',
  )
  @RequireScope(ApiScope.OrganizationRead)
  @ApiOperation({
    summary: 'Retrieves the installed apps of the current organization.',
  })
  @ApiResponse({
    status: 200,
    description: 'The active installations of the current organization.',
    type: [AppInstallationResponseDto],
  })
  getInstallations() {
    return this.marketplaceApplication.getInstallations();
  }

  @Get('apps/:slug')
  @WithoutRolePermission('the public app catalogue')
  @RequireScope(ApiScope.OrganizationRead)
  @ApiOperation({
    summary: 'Retrieves the given published app, the consent screen payload.',
  })
  @ApiParam({
    name: 'slug',
    required: true,
    type: String,
    description: 'The app unique slug',
  })
  @ApiResponse({
    status: 200,
    description: 'The published app details.',
    type: MarketplaceAppResponseDto,
  })
  @ApiResponse({ status: 404, description: 'The marketplace app not found.' })
  getMarketplaceApp(@Param('slug') slug: string) {
    return this.marketplaceApplication.getMarketplaceApp(slug);
  }

  @Post('apps/:slug/install')
  @RequireRolePermission('Mutate', AbilitySubject.Preferences)
  @UseGuards(FirstPartySessionGuard)
  @ApiOperation({
    summary: 'Installs the given app into the current organization.',
  })
  @ApiParam({
    name: 'slug',
    required: true,
    type: String,
    description: 'The app unique slug',
  })
  @ApiResponse({
    status: 201,
    description:
      'The app installed successfully. The plaintext api key is returned exactly once.',
    type: InstallAppResponseDto,
  })
  @ApiResponse({
    status: 400,
    description:
      'The app is not installable or the requested scopes are invalid.',
  })
  @ApiResponse({ status: 404, description: 'The marketplace app not found.' })
  @ApiResponse({
    status: 403,
    description:
      'An API key may not manage marketplace apps or installations, or the ' +
      "organisation's plan doesn't include the app (APP_NOT_ENTITLED).",
  })
  installApp(
    @Param('slug') slug: string,
    @Body() installAppDto: InstallAppDto,
  ) {
    return this.marketplaceApplication.installApp(slug, installAppDto.scopes);
  }

  @Post('apps/self/build')
  @WithoutRolePermission(
    "an installed app reporting its own build, checked against the app's own key",
  )
  @HttpCode(204)
  // An installed app may say which build it runs even while the plan does not
  // cover it: the report touches none of the organisation's data, and it shows
  // the app is alive the moment the plan covers it again.
  @AppEntitlementExempt(
    'an app reporting its own build reads and writes nothing of the organisation',
  )
  // Deliberately unscoped: the app is describing itself, and which
  // installation it is comes from the credential rather than from a grant.
  // Requiring a scope would silently stop every app installed before that
  // scope existed from ever reporting. `ReportAppBuildService` still refuses
  // any caller that is not an installation's own key.
  @ScopeExempt(
    'an installed app reporting its own build; the installation is taken ' +
      'from the credential and a scope would lock out apps installed before it',
  )
  @ApiOperation({
    summary: 'Records the build the calling app is running.',
    description:
      'Called by an installed app with its own installation api key. Which ' +
      'app is reporting is taken from the credential, never from the body, ' +
      'so an app can only ever report its own build.',
  })
  @ApiResponse({ status: 204, description: 'The build was recorded.' })
  @ApiResponse({
    status: 400,
    description:
      'The reported build is not shaped like a version, commit, build time ' +
      'and environment.',
  })
  @ApiResponse({
    status: 403,
    description: 'Only an installed app may report its build.',
  })
  reportAppBuild(@Body() reportAppBuildDto: ReportAppBuildDto) {
    return this.marketplaceApplication.reportAppBuild(reportAppBuildDto);
  }

  @Post('installations/:id/launch')
  @RequireRolePermission('Launch', AbilitySubject.InstalledApp)
  @HttpCode(200)
  // A person's session, or a key a person made for themselves holding
  // apps:launch (a desktop app's device key). Never an app's own key.
  @RequireScope(ApiScope.AppsLaunch)
  @UseGuards(NotAnAppKeyGuard)
  @ApiOperation({
    summary:
      "Signs a short-lived URL into an installed app's own interface. Apps " +
      'are separate products on their own origins; this is how the platform ' +
      'vouches for who is arriving. Open to first-party sessions and to ' +
      "personal API keys holding apps:launch; an app installation's own key " +
      'is refused.',
  })
  @ApiResponse({ status: 200, description: 'The signed launch URL.' })
  @ApiResponse({
    status: 403,
    description:
      "The organisation's plan doesn't include the app (APP_NOT_ENTITLED).",
  })
  @ApiResponse({
    status: 404,
    description:
      "The installation is not this organization's, or the app publishes no interface.",
  })
  signLaunch(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    // The role ability AuthorizationGuard attached for the role check above,
    // so a launch's `manage` is decided from the same role, read fresh.
    return this.marketplaceApplication.signLaunch(id, (req as any).ability);
  }

  @Post('installations/:id/deliver-key')
  @RequireRolePermission('Mutate', AbilitySubject.Preferences)
  @HttpCode(200)
  @UseGuards(FirstPartySessionGuard)
  @ApiOperation({
    summary:
      "Sends the installed app a fresh key for this organisation's " +
      'installation at its install url. The old key is revoked only once the ' +
      'app accepts the new one.',
  })
  @ApiResponse({ status: 200, description: 'The app accepted the new key.' })
  @ApiResponse({
    status: 502,
    description: "The app didn't accept it; nothing changed.",
  })
  deliverInstallationKey(@Param('id', ParseIntPipe) id: number) {
    return this.marketplaceApplication.deliverInstallationKey(id);
  }

  @Post('installations/:id/approve-scopes')
  @RequireRolePermission('Mutate', AbilitySubject.Preferences)
  @HttpCode(200)
  @UseGuards(FirstPartySessionGuard)
  @ApiOperation({
    summary:
      "Widens this organisation's installation to the scopes its listing " +
      'now asks for. Until then the app keeps the access it was installed ' +
      "with. The app's key gains the scopes; nothing is re-sent.",
  })
  @ApiResponse({
    status: 200,
    description: 'The installation, as now granted.',
    type: AppInstallationResponseDto,
  })
  @ApiResponse({ status: 404, description: 'That app is not installed here.' })
  approveInstallationScopes(@Param('id', ParseIntPipe) id: number) {
    return this.marketplaceApplication.approveInstallationScopes(id);
  }

  @Delete('installations/:id')
  @RequireRolePermission('Mutate', AbilitySubject.Preferences)
  @UseGuards(FirstPartySessionGuard)
  @ApiOperation({
    summary:
      'Uninstalls the given app installation of the current organization.',
  })
  @ApiParam({
    name: 'id',
    required: true,
    type: Number,
    description: 'The app installation id',
  })
  @ApiResponse({
    status: 200,
    description: 'The app uninstalled successfully.',
    type: UninstallAppResponseDto,
  })
  @ApiResponse({ status: 404, description: 'The app installation not found.' })
  @ApiResponse({
    status: 403,
    description: 'An API key may not manage marketplace apps or installations.',
  })
  uninstallApp(@Param('id', ParseIntPipe) id: number) {
    return this.marketplaceApplication.uninstallApp(id);
  }
}
