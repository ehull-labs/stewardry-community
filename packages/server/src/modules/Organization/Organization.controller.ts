import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiExtraModels,
  getSchemaPath,
  ApiParam,
} from '@nestjs/swagger';
import {
  Controller,
  Post,
  Put,
  Get,
  Body,
  HttpCode,
  Param,
  UseGuards,
} from '@nestjs/common';
import { FirstPartySessionGuard } from '@/modules/Marketplace/FirstPartySession.guard';
import { ScopeGuard } from '@/modules/Auth/scopes/Scope.guard';
import { RequireScope } from '@/modules/Auth/scopes/RequireScope.decorator';
import { ApiScope } from '@/common/types/Scopes';
import { Throttle } from '@nestjs/throttler';
import { BuildOrganizationService } from './commands/BuildOrganization.service';
import {
  BuildOrganizationDto,
  UpdateOrganizationDto,
} from './dtos/Organization.dto';
import { GetCurrentOrganizationService } from './queries/GetCurrentOrganization.service';
import { UpdateOrganizationService } from './commands/UpdateOrganization.service';
import { IgnoreTenantInitializedRoute } from '../Tenancy/EnsureTenantIsInitialized.guard';
import { IgnoreTenantSeededRoute } from '../Tenancy/EnsureTenantIsSeeded.guards';
import { IgnoreTenantModelsInitialize } from '../Tenancy/TenancyInitializeModels.guard';
import { IgnoreUserVerifiedRoute } from '../Auth/guards/EnsureUserVerified.guard';
import { GetBuildOrganizationBuildJob } from './commands/GetBuildOrganizationJob.service';
import { OrganizationBaseCurrencyLocking } from './Organization/OrganizationBaseCurrencyLocking.service';
import {
  OrganizationBuildResponseExample,
  OrganizationBuiltResponseExample,
} from './Organization.swagger';
import { GetCurrentOrganizationResponseDto } from './dtos/GetCurrentOrganizationResponse.dto';
import { OrganizationBuildJobResponseDto } from './dtos/OrganizationBuildJobResponse.dto';
import { ApiCommonHeaders } from '@/common/decorators/ApiCommonHeaders';
import { OrgBaseCurrencyMutateAbilitiesResponseDto } from './dtos/OrgBaseCurrencyMutateAbilitiesResponse.dto';
import { ScopeResource } from '@/modules/Auth/scopes/ScopeResource.decorator';
import { RequireRolePermission } from '@/modules/Roles/RequirePermission.decorator';
import { AbilitySubject } from '@/modules/Roles/Roles.types';
import { ClsService } from 'nestjs-cls';
import { WithoutRolePermission } from '@/modules/Roles/WithoutRolePermission.decorator';

@ApiTags('Organization')
@Controller('organization')
@ScopeResource({
  read: ApiScope.OrganizationRead,
  write: ApiScope.OrganizationWrite,
})
@IgnoreTenantInitializedRoute()
@IgnoreTenantSeededRoute()
@IgnoreTenantModelsInitialize()
@ApiExtraModels(GetCurrentOrganizationResponseDto)
@ApiExtraModels(OrganizationBuildJobResponseDto)
@ApiExtraModels(OrgBaseCurrencyMutateAbilitiesResponseDto)
@ApiCommonHeaders()
export class OrganizationController {
  constructor(
    private readonly buildOrganizationService: BuildOrganizationService,
    private readonly getCurrentOrgService: GetCurrentOrganizationService,
    private readonly updateOrganizationService: UpdateOrganizationService,
    private readonly getBuildOrganizationJobService: GetBuildOrganizationBuildJob,
    private readonly orgBaseCurrencyLockingService: OrganizationBaseCurrencyLocking,
    private readonly cls: ClsService,
  ) {}

  @Post('build')
  @WithoutRolePermission(
    'runs before the organisation exists, so there are no roles yet',
  )
  @HttpCode(200)
  @UseGuards(FirstPartySessionGuard)
  @ApiOperation({ summary: 'Build organization database' })
  @ApiBody({ type: BuildOrganizationDto })
  @ApiResponse({
    status: 200,
    description: 'The organization database has been initialized',
    example: OrganizationBuildResponseExample,
  })
  @ApiResponse({
    status: 500,
    example: OrganizationBuiltResponseExample,
  })
  async build(@Body() buildDTO: BuildOrganizationDto) {
    const result = await this.buildOrganizationService.buildRunJob(buildDTO);

    return {
      type: 'success',
      code: 'ORGANIZATION.DATABASE.INITIALIZED',
      message: 'The organization database has been initialized.',
      data: result,
    };
  }

  @Get('build/:buildJobId')
  @WithoutRolePermission(
    'runs before the organisation exists, so there are no roles yet',
  )
  @Throttle({ default: { limit: 300, ttl: 60000 } }) // 300 req/min
  @ApiParam({
    name: 'buildJobId',
    required: true,
    type: Number,
    description: 'The build job id',
  })
  @HttpCode(200)
  @ApiOperation({ summary: 'Gets the organization build job details' })
  @ApiResponse({
    status: 200,
    description: 'Returns the organization build job details',
    schema: {
      $ref: getSchemaPath(OrganizationBuildJobResponseDto),
    },
  })
  async buildJob(@Param('buildJobId') buildJobId: string) {
    const userId = this.cls.get<number>('userId');
    return this.getBuildOrganizationJobService.getJobDetails(
      buildJobId,
      userId,
    );
  }

  @Get('current')
  @WithoutRolePermission(
    'the organisation the app is signed in to, which the whole app reads',
  )
  @HttpCode(200)
  @IgnoreUserVerifiedRoute()
  @UseGuards(ScopeGuard)
  @RequireScope(ApiScope.OrganizationRead)
  @ApiOperation({ summary: 'Get current organization' })
  @ApiResponse({
    status: 200,
    description: 'Returns the current organization',
    schema: {
      $ref: getSchemaPath(GetCurrentOrganizationResponseDto),
    },
  })
  async currentOrganization() {
    const organization =
      await this.getCurrentOrgService.getCurrentOrganization();

    return organization;
  }

  @Get('base-currency-mutate')
  @WithoutRolePermission('says only whether the base currency can still change')
  @ApiOperation({
    summary: 'Retrieves the base currency mutation lock abilities.',
  })
  @ApiResponse({
    status: 200,
    description: 'The base currency mutation abilities.',
    schema: { $ref: getSchemaPath(OrgBaseCurrencyMutateAbilitiesResponseDto) },
  })
  async baseCurrencyMutate() {
    const abilities =
      await this.orgBaseCurrencyLockingService.baseCurrencyMutateLocks();

    return { abilities };
  }

  // Rewriting the organization profile (name, base currency, locale) is a
  // first-party operation; no scope exists for it and no app may perform it.
  @Put()
  @RequireRolePermission('Mutate', AbilitySubject.Preferences)
  @HttpCode(200)
  @UseGuards(FirstPartySessionGuard)
  @ApiOperation({ summary: 'Update organization information' })
  @ApiBody({ type: UpdateOrganizationDto })
  @ApiResponse({
    status: 200,
    description: 'Organization information has been updated successfully',
  })
  async updateOrganization(@Body() updateDTO: UpdateOrganizationDto) {
    await this.updateOrganizationService.execute(updateDTO);

    return {
      code: 200,
      message: 'Organization information has been updated successfully.',
    };
  }
}
