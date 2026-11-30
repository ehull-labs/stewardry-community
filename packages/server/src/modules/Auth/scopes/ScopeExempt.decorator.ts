import { SetMetadata } from '@nestjs/common';

export const SCOPE_EXEMPT_KEY = 'scopeExempt';

/**
 * Declares that a route deliberately requires no scope, and says why.
 *
 * The scope gate treats a route that declares nothing as an accident: under
 * `warn` it logs every scoped key that reaches it, under `enforce` it refuses
 * them. That is the right default, since an undecorated route is how a
 * read-only key once got to post journals. But a few routes are unscoped on
 * purpose, such as an installed app reporting its own build, where the
 * caller is identified by its credential rather than by what it was granted
 * and a scope would lock out every app installed before the scope existed.
 * Without this marker such a route fills the warn log for ever and breaks
 * the day enforcement is switched on.
 *
 * It applies to a handler only, never to a controller, so each exemption is
 * a visible decision in the diff next to the route it covers. It does not
 * override `@RequireScope` or a `@ScopeResource` family: a route that
 * declares a scope keeps it, and the exemption is simply unused.
 *
 * `ScopeCoverage.spec.ts` lists the controllers whose routes must each carry
 * either `@RequireScope` or this marker.
 * @param reason - Why the route needs no scope, for the reviewer and the log.
 * @example
 * ```typescript
 * @Post('apps/self/build')
 * @ScopeExempt('the app is describing itself; the installation comes from the credential')
 * reportAppBuild(@Body() dto: ReportAppBuildDto) { ... }
 * ```
 */
export const ScopeExempt = (reason: string) =>
  SetMetadata(SCOPE_EXEMPT_KEY, reason);
