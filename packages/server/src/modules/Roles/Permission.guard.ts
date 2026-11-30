import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AnyAbility } from '@casl/ability';
import { Request } from 'express';
import {
  REQUIRED_PERMISSION_KEY,
  RequiredPermission,
} from './RequirePermission.decorator';

/**
 * Whether a role's ability holds a permission: the check this guard makes.
 * Shared so that anything else deciding by role (an app launch saying whether
 * the person may manage apps) decides exactly as the route would.
 * @param {AnyAbility} ability - As AuthorizationGuard built it for the request.
 * @param {RequiredPermission} permission
 * @returns {boolean}
 */
export function abilityAllows(
  ability: AnyAbility,
  { ability: action, subject }: RequiredPermission,
): boolean {
  return ability.can(action, subject);
}

/**
 * Guard that checks CASL `ability` on the request (attached by AuthorizationGuard).
 */
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermission =
      this.reflector.getAllAndOverride<RequiredPermission>(
        REQUIRED_PERMISSION_KEY,
        [context.getHandler(), context.getClass()],
      );

    if (!requiredPermission) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const ability = (request as any).ability;

    if (!ability) {
      throw new ForbiddenException(
        'Ability instance not found. Ensure AuthorizationGuard is applied.',
      );
    }

    const { ability: action, subject } = requiredPermission;

    if (!abilityAllows(ability, requiredPermission)) {
      throw new ForbiddenException(
        `You do not have permission to ${action} ${subject}`,
      );
    }

    return true;
  }
}
