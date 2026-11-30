import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { IsString, IsNotEmpty, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ApiScope } from '@/common/types/Scopes';
import { IgnoreUserVerifiedRoute } from '@/modules/Auth/guards/EnsureUserVerified.guard';
import { RequireScope } from '@/modules/Auth/scopes/RequireScope.decorator';
import { ScopeGuard } from '@/modules/Auth/scopes/Scope.guard';
import { UserSessionOnlyGuard } from '@/modules/Auth/guards/UserSessionOnly.guard';
import { RequireRolePermissionOnceBuilt } from '@/modules/Roles/RequirePermission.decorator';
import { IgnoreTenantInitializedRoute } from '@/modules/Tenancy/EnsureTenantIsInitialized.guard';
import { IgnoreTenantSeededRoute } from '@/modules/Tenancy/EnsureTenantIsSeeded.guards';
import { IgnoreTenantModelsInitialize } from '@/modules/Tenancy/TenancyInitializeModels.guard';
import { AbilitySubject } from '@/modules/Roles/Roles.types';
import { VerifyCompanyProfileService } from './commands/VerifyCompanyProfile.service';
import { GetCompanyProfileService } from './queries/GetCompanyProfile.service';
import { ScopeResource } from '@/modules/Auth/scopes/ScopeResource.decorator';
import { callerMayReadTaxIdentifiers } from '@/modules/Auth/scopes/TaxIdentifiersAccess';
import { ClsService } from 'nestjs-cls';
import { omit } from 'lodash';
import { WithoutRolePermission } from '@/modules/Roles/WithoutRolePermission.decorator';

export class VerifyCompanyDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  @ApiProperty({
    description: 'The Companies House number to look up',
    example: '13766118',
  })
  companyNumber: string;
}

@ApiTags('Company profile')
@Controller('organization/company-profile')
@ScopeResource({
  read: ApiScope.OrganizationRead,
  write: ApiScope.OrganizationWrite,
})
export class CompaniesHouseController {
  constructor(
    private readonly verifyService: VerifyCompanyProfileService,
    private readonly getService: GetCompanyProfileService,
    private readonly clsService: ClsService,
  ) {}

  /**
   * The stored company record. This is the shared answer other apps read
   * rather than each keeping their own copy. The company number is a tax
   * identifier, so an API key without the tax identifiers scope gets the
   * record without it, as on the current organisation response.
   */
  @Get()
  @WithoutRolePermission(
    'public Companies House record shown in the app header and settings',
  )
  @HttpCode(200)
  @IgnoreUserVerifiedRoute()
  @IgnoreTenantInitializedRoute()
  @IgnoreTenantSeededRoute()
  @IgnoreTenantModelsInitialize()
  @UseGuards(ScopeGuard)
  @RequireScope(ApiScope.OrganizationRead)
  @ApiOperation({ summary: "The organization's verified company profile" })
  @ApiResponse({
    status: 200,
    description:
      'The company record, with what the register confirmed, what a person ' +
      'overrode, and when the register was last asked. Null if never verified.',
  })
  async profile() {
    const profile = await this.getService.execute();

    if (!profile || callerMayReadTaxIdentifiers(this.clsService)) {
      return profile;
    }
    return {
      ...profile,
      effective: omit(profile.effective, 'companyNumber'),
      verified: omit(profile.verified, 'companyNumber'),
    };
  }

  /**
   * The tax reference, behind its own scope: the register cannot confirm it,
   * and an app reading public company details has no need of it.
   */
  @Get('tax-identifiers')
  @WithoutRolePermission('tax references shown on documents and settings')
  @HttpCode(200)
  @IgnoreUserVerifiedRoute()
  @UseGuards(ScopeGuard)
  @RequireScope(ApiScope.CompanyTaxIdentifiersRead)
  @ApiOperation({ summary: "The organization's tax reference (user-provided)" })
  @ApiResponse({
    status: 200,
    description:
      'The UTR, VAT registration, company number and tax number, always ' +
      'marked as user-provided because Companies House does not publish the ' +
      'tax references. The current organization response leaves these out ' +
      'for an API key without this scope.',
  })
  async taxIdentifiers() {
    return this.getService.taxIdentifiers();
  }

  /**
   * Asks the register, now.
   *
   * For a signed-in person only, and enforced rather than merely intended:
   * omitting `@RequireScope` restricts nothing, so until the guard below was
   * added every API key in the tenant could call this — spending the
   * organisation's Companies House rate limit and overwriting what the
   * register had said. If an app needs it later, give it a scope of its own.
   *
   * Open during setup, before the organisation is built, so a company that
   * verifies there starts its financial year from the register (ticket #52).
   * The profile lives in the system database, and until the build there is
   * nobody in the organisation but the person setting it up.
   */
  @Post('verify')
  @HttpCode(200)
  @IgnoreTenantInitializedRoute()
  @IgnoreTenantSeededRoute()
  @IgnoreTenantModelsInitialize()
  @UseGuards(UserSessionOnlyGuard)
  @RequireRolePermissionOnceBuilt('Mutate', AbilitySubject.Preferences)
  @ApiOperation({
    summary: 'Look the company up in the Companies House register',
  })
  @ApiResponse({ status: 200, description: 'The stored, verified profile.' })
  async verify(@Body() dto: VerifyCompanyDto) {
    await this.verifyService.execute(dto.companyNumber);
    return this.getService.execute();
  }
}
