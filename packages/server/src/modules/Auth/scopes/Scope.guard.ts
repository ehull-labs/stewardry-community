import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ClsService } from 'nestjs-cls';
import {
  ApiScope,
  CLS_API_KEY_ID,
  CLS_API_KEY_SCOPES,
  scopesSatisfy,
} from '@/common/types/Scopes';
import { getAuthApiKey } from '../Auth.utils';
import { REQUIRED_SCOPE_KEY } from './RequireScope.decorator';
import { SCOPE_EXEMPT_KEY } from './ScopeExempt.decorator';
import {
  SCOPE_RESOURCE_KEY,
  ScopeResourceDefinition,
  deriveRequiredScope,
} from './ScopeResource.decorator';

/**
 * How the gate treats a scoped key that reaches a route declaring no scope.
 *
 * `enforce` refuses it. `warn` allows it and logs what would have been
 * refused, which is the only safe way to turn default-deny on against live
 * integrations: an app that is quietly relying on an ungated route shows up in
 * the log rather than in an outage. `off` restores the original fail-open
 * behaviour and exists so the flip can be reverted without a deploy.
 */
export type ScopeEnforcementMode = 'enforce' | 'warn' | 'off';

/**
 * Reads the enforcement mode from the environment, defaulting to `warn`.
 *
 * The default is deliberately not `enforce`: this gate went from covering six
 * scopes to covering every resource family, and the first deploy of that must
 * not be the one that discovers which routes a partner backend was silently
 * depending on. Promote to `enforce` once the warn log is quiet.
 * @returns {ScopeEnforcementMode} The configured mode.
 */
export function getScopeEnforcementMode(): ScopeEnforcementMode {
  const configured = (process.env.API_SCOPE_ENFORCEMENT || '').toLowerCase();

  if (
    configured === 'enforce' ||
    configured === 'off' ||
    configured === 'warn'
  ) {
    return configured;
  }
  return 'warn';
}

/**
 * Guard that checks the scopes granted to the authenticating API key against
 * the scope the route demands. Scopes only ever narrow API key traffic, the
 * user's CASL ability is still enforced separately by `PermissionGuard`.
 *
 * It is registered as an `APP_GUARD` in `Auth.module.ts`, immediately after
 * `MixedAuthGuard` and never before it: app-level guards run in registration
 * order, and one placed ahead of authentication would see neither a principal
 * nor the api key context. Global registration is deliberate — applied by hand
 * it reached twenty-five controllers out of a hundred and three, which is how
 * a key holding four read scopes could post journals. The guard still reads
 * the principal off the request and refuses a scoped route it reaches
 * unauthenticated, rather than waving it through.
 *
 * The required scope comes from one of two places, in order: an explicit
 * `@RequireScope` on the handler or controller, or the `@ScopeResource` family
 * of the controller combined with the request's HTTP method. A route with
 * neither is an ungated route, and what happens to a scoped key that reaches
 * one is the enforcement mode's decision rather than an unconditional pass,
 * unless the handler carries `@ScopeExempt` to say the omission is deliberate.
 */
@Injectable()
export class ScopeGuard implements CanActivate {
  private readonly logger = new Logger(ScopeGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly clsService: ClsService,
  ) {}

  /**
   * Checks whether the authenticating API key holds the scope the route requires.
   * @param {ExecutionContext} context - The execution context.
   * @returns {boolean} True when the request may proceed.
   * @throws {ForbiddenException} When the request holds no principal, or the API
   *   key is missing the required scope.
   */
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const apiKey = getAuthApiKey(request?.headers?.authorization || '');

    // JWT authenticated (first-party webapp) requests carry no API key and
    // therefore no scopes, they must never be blocked by the scope gate.
    if (!apiKey) {
      return true;
    }
    const explicitScope = this.reflector.getAllAndOverride<ApiScope>(
      REQUIRED_SCOPE_KEY,
      [context.getHandler(), context.getClass()],
    );
    const resource = this.reflector.getAllAndOverride<ScopeResourceDefinition>(
      SCOPE_RESOURCE_KEY,
      [context.getHandler(), context.getClass()],
    );

    // An explicit @RequireScope always wins: it is how a route says the HTTP
    // method is the wrong signal for it.
    const requiredScope =
      explicitScope ??
      (resource ? deriveRequiredScope(resource, request?.method) : null);

    // The family is declared and it has no write scope, yet this is a write.
    // That is not an ungated route — it is an annotated one saying the write
    // does not exist — so it is refused in every enforcement mode. Leaving it
    // to the mode would let `warn` wave a POST through to a read-only family.
    const isWriteOnReadOnlyResource =
      !explicitScope && !!resource && requiredScope === null;

    // The principal comes from the request, not from ambient CLS: a route that
    // is both public and scoped, or a guard ordering mistake, then fails closed
    // instead of accepting an unauthenticated caller.
    if (requiredScope && !request?.user) {
      throw new ForbiddenException(
        `The route requires an authenticated principal holding the scope: ${requiredScope}`,
      );
    }
    const apiKeyId = this.clsService.get(CLS_API_KEY_ID);

    // The caller authenticated with an API key, yet its context is missing: the
    // granted scopes are simply unknown here, which can only be a refusal.
    if (requiredScope && !apiKeyId) {
      throw new ForbiddenException(
        `The scopes of the API key could not be resolved for the required scope: ${requiredScope}`,
      );
    }
    const grantedScopes = this.clsService.get<string[] | null>(
      CLS_API_KEY_SCOPES,
    );

    // A null scope list marks a key that was never scoped, the legacy keys and
    // the ones the first-party webapp issues, which stay as unrestricted as
    // they are today. An empty list grants nothing on purpose, and is denied.
    if (grantedScopes === null || grantedScopes === undefined) {
      return true;
    }
    if (isWriteOnReadOnlyResource) {
      throw new ForbiddenException(
        `The route is read-only for API keys: ${resource.read.split(':')[0]} grants no write scope.`,
      );
    }
    // A scoped key on a route that declares nothing. Fail-open here is what
    // made a read-only grant able to post journals, so it is the enforcement
    // mode that decides, not a bare `return true`.
    if (!requiredScope) {
      // Declared unscoped on purpose, with the reason beside the route. Only
      // the handler is consulted: an exemption is a per-route decision, never
      // something a controller inherits wholesale.
      if (this.reflector.get<string>(SCOPE_EXEMPT_KEY, context.getHandler())) {
        return true;
      }
      return this.handleUngatedRoute(context, request);
    }
    if (!scopesSatisfy(grantedScopes, requiredScope)) {
      throw new ForbiddenException(
        `The API key is missing the required scope: ${requiredScope}`,
      );
    }
    return true;
  }

  /**
   * Decides what a scoped key may do on a route that declares no scope.
   * @param {ExecutionContext} context - The execution context.
   * @param {any} request - The incoming request.
   * @returns {boolean} True when the request may proceed.
   * @throws {ForbiddenException} When enforcement is on.
   */
  private handleUngatedRoute(context: ExecutionContext, request: any): boolean {
    const mode = getScopeEnforcementMode();

    if (mode === 'off') {
      return true;
    }
    const route = `${request?.method} ${request?.route?.path ?? request?.url}`;
    const handler = `${context.getClass().name}.${context.getHandler().name}`;
    const message =
      `A scoped API key reached ${route} (${handler}), which declares no ` +
      `required scope. Annotate it with @ScopeResource or @RequireScope.`;

    if (mode === 'warn') {
      this.logger.warn(`[scope-gate:warn] ${message}`);
      return true;
    }
    this.logger.warn(`[scope-gate:deny] ${message}`);

    throw new ForbiddenException(
      'This API key is scoped, and the route it reached grants no scope.',
    );
  }
}
