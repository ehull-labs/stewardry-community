import { SetMetadata } from '@nestjs/common';
import { ApiScope } from '@/common/types/Scopes';

export const SCOPE_RESOURCE_KEY = 'scopeResource';

/**
 * The read and write scopes of one resource family. A resource declares the
 * pair once and every route under it derives its requirement from the HTTP
 * method, so a new endpoint on an annotated controller is gated the day it is
 * written rather than the day somebody remembers to decorate it.
 *
 * A family with no write surface leaves `write` null; a write reaching it is
 * then refused outright rather than falling through to the read scope.
 */
export interface ScopeResourceDefinition {
  read: ApiScope;
  write: ApiScope | null;
}

/**
 * Declares which resource family a controller belongs to, so the scope gate
 * can derive the required scope per route: `read` for GET/HEAD/OPTIONS,
 * `write` for POST/PUT/PATCH/DELETE.
 *
 * Annotating the controller rather than every handler is what makes the gate
 * hold over time. Roughly five hundred routes spread across a hundred
 * controllers cannot be kept individually decorated by hand — the previous
 * attempt left twenty-eight of thirty-four scopes enforced nowhere at all —
 * whereas one declaration per controller is small enough to review in a diff
 * and is checked for completeness by `ScopeCoverage.spec.ts`.
 *
 * Where the HTTP method is the wrong signal — a POST that only queries, a GET
 * that exposes something narrower than the family read — put `@RequireScope`
 * on the handler. It always wins over the derived scope.
 *
 * @param resource - The read/write scope pair of the family.
 * @example
 * ```typescript
 * @Controller('sale-invoices')
 * @ScopeResource({ read: ApiScope.InvoicesRead, write: ApiScope.InvoicesWrite })
 * export class SaleInvoicesController {
 *   @Get()           // derives invoices:read
 *   @Post()          // derives invoices:write
 *
 *   @Post('search')  // a POST that only reads, so it says so explicitly
 *   @RequireScope(ApiScope.InvoicesRead)
 *   search() { ... }
 * }
 * ```
 */
export const ScopeResource = (resource: ScopeResourceDefinition) =>
  SetMetadata(SCOPE_RESOURCE_KEY, resource);

/**
 * HTTP methods that only ever read. Everything else is treated as a write,
 * so an unrecognised or newly added verb fails towards the stricter scope
 * rather than the looser one.
 */
const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Resolves the scope a request needs from its resource family and method.
 * @param {ScopeResourceDefinition} resource - The family declared by the controller.
 * @param {string} method - The HTTP method of the request.
 * @returns {ApiScope | null} The required scope, or null when the family has
 *   no write scope and the request is a write.
 */
export function deriveRequiredScope(
  resource: ScopeResourceDefinition,
  method: string,
): ApiScope | null {
  if (READ_METHODS.has((method || '').toUpperCase())) {
    return resource.read;
  }
  return resource.write;
}
