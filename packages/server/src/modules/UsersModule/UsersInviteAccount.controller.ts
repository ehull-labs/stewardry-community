import { Controller, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ClsService } from 'nestjs-cls';
import { UsersApplication } from './Users.application';
import { UserSessionOnlyGuard } from '@/modules/Auth/guards/UserSessionOnly.guard';
import { ScopeExempt } from '@/modules/Auth/scopes/ScopeExempt.decorator';
import { TenantAgnosticRoute } from '@/modules/Tenancy/TenancyGlobal.guard';
import { IgnoreTenantModelsInitialize } from '@/modules/Tenancy/TenancyInitializeModels.guard';
import { WithoutRolePermission } from '@/modules/Roles/WithoutRolePermission.decorator';

/**
 * Accepting an invite as someone who already has an account: they come as
 * themselves, from a session, before they belong to the organisation. The
 * organisation comes from the invite, so no `organization-id` header is needed.
 */
@Controller('invite')
@ApiTags('Users')
@TenantAgnosticRoute()
@IgnoreTenantModelsInitialize()
@UseGuards(UserSessionOnlyGuard)
@ScopeExempt('first-party session only; the invite names the organisation')
export class UsersInviteAccountController {
  constructor(
    private readonly usersApplication: UsersApplication,
    private readonly cls: ClsService,
  ) {}

  /**
   * Accept a user invitation as the signed-in account.
   */
  @Post('accept/:token/existing')
  @WithoutRolePermission(
    'accepting an invitation, before the person has a role',
  )
  @ApiOperation({ summary: 'Accept an invitation as the signed-in account.' })
  async acceptInvite(@Param('token') token: string) {
    await this.usersApplication.acceptInviteAsSignedInUser(
      token,
      this.cls.get<number>('userId'),
    );

    return {
      message: 'The invitation has been accepted successfully.',
    };
  }
}
