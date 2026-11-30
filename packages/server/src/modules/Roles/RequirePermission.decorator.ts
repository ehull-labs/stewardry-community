import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { AuthorizationGuard } from './Authorization.guard';
import { PermissionGuard } from './Permission.guard';
import { RolePermissionOnceBuiltGuard } from './RolePermissionOnceBuilt.guard';
import { AbilitySubject } from './Roles.types';

export const REQUIRED_PERMISSION_KEY = 'requiredPermission';

export interface RequiredPermission {
  ability: string;
  subject: AbilitySubject | string;
}

/**
 * Decorator to specify required ability and subject for a route handler or controller.
 * @param ability - The ability/action required (e.g., 'Create', 'View', 'Edit', 'Delete')
 * @param subject - The subject/entity the ability applies to (e.g., AbilitySubject.Item, AbilitySubject.SaleInvoice)
 * @example
 * ```typescript
 * @RequirePermission('Create', AbilitySubject.Item)
 * @Post()
 * async createItem(@Body() dto: CreateItemDto) { ... }
 *
 * @RequirePermission('View', AbilitySubject.SaleInvoice)
 * @Get(':id')
 * async getInvoice(@Param('id') id: number) { ... }
 * ```
 */
export const RequirePermission = (
  ability: string,
  subject: AbilitySubject | string,
) => SetMetadata(REQUIRED_PERMISSION_KEY, { ability, subject });

/**
 * `@RequirePermission` with its guards, for a single route on a controller
 * whose other routes stay open to every member. Reading the role needs the
 * organisation's database, so a controller with routes used before the build
 * has to guard route by route.
 */
export const RequireRolePermission = (
  ability: string,
  subject: AbilitySubject | string,
) =>
  applyDecorators(
    UseGuards(AuthorizationGuard, PermissionGuard),
    RequirePermission(ability, subject),
  );

/**
 * `@RequireRolePermission` for a route also used during setup, when there is no
 * organisation database to hold roles and only the person who signed up.
 */
export const RequireRolePermissionOnceBuilt = (
  ability: string,
  subject: AbilitySubject | string,
) =>
  applyDecorators(
    UseGuards(RolePermissionOnceBuiltGuard),
    RequirePermission(ability, subject),
  );
