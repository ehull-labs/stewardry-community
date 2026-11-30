import { SetMetadata } from '@nestjs/common';

export const WITHOUT_ROLE_PERMISSION_KEY = 'withoutRolePermission';

/**
 * Marks a signed-in route that deliberately has no role permission, and says
 * why: for example, it acts only on the person's own account, it runs before
 * the organisation exists, or the handler checks the role itself. Every other
 * signed-in route must declare a permission (`route-permissions.spec.ts`).
 */
export const WithoutRolePermission = (reason: string) =>
  SetMetadata(WITHOUT_ROLE_PERMISSION_KEY, reason);
