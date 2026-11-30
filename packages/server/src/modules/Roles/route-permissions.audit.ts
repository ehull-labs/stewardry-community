import * as fs from 'fs';
import * as path from 'path';
import {
  GUARDS_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants';
import { RequestMethod } from '@nestjs/common';
import { IS_PUBLIC_ROUTE } from '@/modules/Auth/Auth.constants';
import { AuthorizationGuard } from './Authorization.guard';
import { PermissionGuard } from './Permission.guard';
import { RolePermissionOnceBuiltGuard } from './RolePermissionOnceBuilt.guard';
import {
  REQUIRED_PERMISSION_KEY,
  RequiredPermission,
} from './RequirePermission.decorator';
import { WITHOUT_ROLE_PERMISSION_KEY } from './WithoutRolePermission.decorator';

export interface AuditedRoute {
  controller: string;
  file: string;
  handler: string;
  method: string;
  path: string;
  /** How the route is protected, or why it needs no role check. */
  protection:
    | { kind: 'public' }
    | { kind: 'permission'; permission: RequiredPermission }
    | { kind: 'without-role-permission'; reason: string }
    | { kind: 'unprotected'; detail: string };
}

const MODULES_DIR = path.resolve(__dirname, '..');

function controllerFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return controllerFiles(full);
    return /\.controller\.ts$/.test(entry.name) ? [full] : [];
  });
}

function meta<T>(key: string, ...targets: any[]): T | undefined {
  for (const target of targets) {
    const value = Reflect.getMetadata(key, target);
    if (value !== undefined) return value;
  }
  return undefined;
}

function guardsOf(handler: any, cls: any): any[] {
  return [
    ...(Reflect.getMetadata(GUARDS_METADATA, cls) || []),
    ...(Reflect.getMetadata(GUARDS_METADATA, handler) || []),
  ];
}

function protectionOf(handler: any, cls: any): AuditedRoute['protection'] {
  if (meta(IS_PUBLIC_ROUTE, handler, cls)) return { kind: 'public' };

  const reason = meta<string>(WITHOUT_ROLE_PERMISSION_KEY, handler, cls);
  if (reason) return { kind: 'without-role-permission', reason };

  const permission = meta<RequiredPermission>(
    REQUIRED_PERMISSION_KEY,
    handler,
    cls,
  );
  const guards = guardsOf(handler, cls);
  const enforced =
    guards.includes(RolePermissionOnceBuiltGuard) ||
    (guards.includes(AuthorizationGuard) && guards.includes(PermissionGuard));

  if (permission && enforced) return { kind: 'permission', permission };
  if (permission) {
    return {
      kind: 'unprotected',
      detail: `declares ${permission.ability} ${permission.subject} but no guard enforces it`,
    };
  }
  return { kind: 'unprotected', detail: 'no permission declared' };
}

/**
 * Every HTTP route in the server, with how it is protected. Reads the real
 * decorator metadata, so it sees exactly what Nest will enforce.
 */
export function auditRoutes(): AuditedRoute[] {
  const routes: AuditedRoute[] = [];

  for (const file of controllerFiles(MODULES_DIR)) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const exported = require(file);
    for (const cls of Object.values<any>(exported)) {
      if (typeof cls !== 'function') continue;
      const basePath = Reflect.getMetadata(PATH_METADATA, cls);
      if (basePath === undefined) continue;

      for (const name of Object.getOwnPropertyNames(cls.prototype)) {
        const handler = cls.prototype[name];
        if (name === 'constructor' || typeof handler !== 'function') continue;
        const method = Reflect.getMetadata(METHOD_METADATA, handler);
        const routePath = Reflect.getMetadata(PATH_METADATA, handler);
        if (method === undefined || routePath === undefined) continue;

        routes.push({
          controller: cls.name,
          file: path.relative(MODULES_DIR, file),
          handler: name,
          method: RequestMethod[method],
          path: `/${[basePath, routePath].flat().join('/')}`.replace(
            /\/+/g,
            '/',
          ),
          protection: protectionOf(handler, cls),
        });
      }
    }
  }
  return routes;
}
