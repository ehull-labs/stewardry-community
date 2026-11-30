import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExcludeController,
  ApiOperation,
  ApiParam,
} from '@nestjs/swagger';
import { PublicRoute } from '@/modules/Auth/guards/jwt.guard';
import { CreateRoleDto } from '@/modules/Roles/dtos/Role.dto';
import { BillingServiceTokenGuard } from './BillingServiceToken.guard';
import { BillingServiceApplication } from './BillingService.application';
import { AssignMemberRoleDto, SetPlanRecordDto } from './dtos/PlanRecord.dto';
import { InviteMemberDto } from './dtos/Members.dto';

/**
 * The routes an external billing service calls with its service token.
 *
 * `@PublicRoute()` takes the controller out of the user-session guards; the
 * token guard stands in for all of them (see `BillingServiceToken.guard.ts`).
 * Every route acts on the organisation in the path, as its owner. See
 * BILLING_SERVICE.md beside this file for the contract.
 *
 * Kept out of the public API document: no customer or app should build
 * against it.
 */
@Controller('billing-service/organizations/:organizationId')
@PublicRoute()
@UseGuards(BillingServiceTokenGuard)
@ApiExcludeController()
@ApiBearerAuth()
@ApiParam({ name: 'organizationId', type: String })
export class BillingServiceController {
  constructor(private readonly billingApp: BillingServiceApplication) {}

  @Post('archive')
  @HttpCode(200)
  async archive() {
    return this.billingApp.archive();
  }

  @Put('plan')
  @HttpCode(200)
  @ApiOperation({ summary: "Set the organisation's plan record" })
  setPlan(@Body() dto: SetPlanRecordDto) {
    return this.billingApp.setPlan(dto);
  }

  @Get('plan')
  @ApiOperation({ summary: "Read the organisation's plan record" })
  getPlan() {
    return this.billingApp.getPlan();
  }

  @Get('usage')
  @ApiOperation({ summary: "Read the organisation's usage counters" })
  getUsage() {
    return this.billingApp.getUsage();
  }

  @Get('members')
  @ApiOperation({ summary: 'List the members with their roles' })
  getMembers() {
    return this.billingApp.getMembers();
  }

  @Post('members')
  @ApiOperation({ summary: 'Invite a member by email with a chosen role' })
  inviteMember(@Body() dto: InviteMemberDto) {
    return this.billingApp.inviteMember(dto);
  }

  @Delete('members/:memberId')
  @ApiOperation({ summary: 'Remove a member, or withdraw their invite' })
  removeMember(@Param('memberId', ParseIntPipe) memberId: number) {
    return this.billingApp.removeMember(memberId);
  }

  @Put('members/:memberId/deactivate')
  @ApiOperation({ summary: 'Deactivate a member' })
  deactivateMember(@Param('memberId', ParseIntPipe) memberId: number) {
    return this.billingApp.deactivateMember(memberId);
  }

  @Put('members/:memberId/activate')
  @ApiOperation({ summary: 'Reactivate a member' })
  activateMember(@Param('memberId', ParseIntPipe) memberId: number) {
    return this.billingApp.activateMember(memberId);
  }

  @Get('roles')
  @ApiOperation({ summary: 'List the roles with their permissions' })
  getRoles() {
    return this.billingApp.getRoles();
  }

  @Post('roles')
  @ApiOperation({ summary: 'Create a role' })
  createRole(@Body() dto: CreateRoleDto) {
    return this.billingApp.createRole(dto);
  }

  @Put('members/:memberId/role')
  @HttpCode(200)
  @ApiOperation({ summary: "Change a member's role" })
  assignMemberRole(
    @Param('memberId', ParseIntPipe) memberId: number,
    @Body() dto: AssignMemberRoleDto,
  ) {
    return this.billingApp.assignMemberRole(memberId, dto.roleId);
  }

  @Get('company-profile')
  @ApiOperation({ summary: "Read the company's register dates" })
  getCompanyProfile() {
    return this.billingApp.getCompanyProfileDates();
  }
}
