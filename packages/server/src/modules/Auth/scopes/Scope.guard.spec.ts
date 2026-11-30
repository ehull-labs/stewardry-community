import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ApiScope,
  CLS_API_KEY_ID,
  CLS_API_KEY_SCOPES,
} from '@/common/types/Scopes';
import { ScopeGuard } from './Scope.guard';
import { REQUIRED_SCOPE_KEY } from './RequireScope.decorator';
import { SCOPE_RESOURCE_KEY } from './ScopeResource.decorator';
import { SCOPE_EXEMPT_KEY } from './ScopeExempt.decorator';

class FakeCls {
  constructor(private readonly values: Record<string, unknown>) {}
  get(key: string) {
    return this.values[key];
  }
}

/**
 * Builds an execution context carrying the given request.
 * @param {Record<string, unknown>} request - The request to expose.
 * @returns {ExecutionContext}
 */
function contextFor(request: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => function handler() {},
    getClass: () => class FakeController {},
  } as unknown as ExecutionContext;
}

/**
 * Builds a reflector resolving the given route metadata.
 * @param {ApiScope | undefined} explicit - Value of `@RequireScope`.
 * @param {unknown} resource - Value of `@ScopeResource`.
 * @param {string | undefined} exempt - Value of `@ScopeExempt` on the handler.
 * @returns {Reflector}
 */
function reflectorFor(
  explicit?: ApiScope,
  resource?: unknown,
  exempt?: string,
): Reflector {
  return {
    get: (key: string) => (key === SCOPE_EXEMPT_KEY ? exempt : undefined),
    getAllAndOverride: (key: string) =>
      key === REQUIRED_SCOPE_KEY
        ? explicit
        : key === SCOPE_RESOURCE_KEY
          ? resource
          : undefined,
  } as unknown as Reflector;
}

const API_KEY_REQUEST = {
  headers: { authorization: 'Bearer bc_abc123' },
  user: { id: 1 },
  method: 'GET',
  url: '/api/sale-invoices',
};

const INVOICES = {
  read: ApiScope.InvoicesRead,
  write: ApiScope.InvoicesWrite,
};

describe('ScopeGuard', () => {
  const originalMode = process.env.API_SCOPE_ENFORCEMENT;

  afterEach(() => {
    process.env.API_SCOPE_ENFORCEMENT = originalMode;
  });

  describe('non api-key traffic', () => {
    it('never blocks a request that carries no api key', () => {
      const guard = new ScopeGuard(
        reflectorFor(ApiScope.InvoicesWrite),
        new FakeCls({}) as any,
      );
      const context = contextFor({
        headers: { authorization: 'Bearer eyJhbGciOi.jwt.token' },
        method: 'POST',
      });
      expect(guard.canActivate(context)).toBe(true);
    });
  });

  describe('deriving the required scope from the http method', () => {
    it('requires the read scope of the family for a GET', () => {
      const guard = new ScopeGuard(
        reflectorFor(undefined, INVOICES),
        new FakeCls({
          [CLS_API_KEY_ID]: 7,
          [CLS_API_KEY_SCOPES]: [ApiScope.InvoicesRead],
        }) as any,
      );
      expect(guard.canActivate(contextFor(API_KEY_REQUEST))).toBe(true);
    });

    it('requires the write scope of the family for a POST', () => {
      const guard = new ScopeGuard(
        reflectorFor(undefined, INVOICES),
        new FakeCls({
          [CLS_API_KEY_ID]: 7,
          [CLS_API_KEY_SCOPES]: [ApiScope.InvoicesRead],
        }) as any,
      );
      const context = contextFor({ ...API_KEY_REQUEST, method: 'POST' });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });

    it('treats an unrecognised verb as a write rather than a read', () => {
      const guard = new ScopeGuard(
        reflectorFor(undefined, INVOICES),
        new FakeCls({
          [CLS_API_KEY_ID]: 7,
          [CLS_API_KEY_SCOPES]: [ApiScope.InvoicesRead],
        }) as any,
      );
      const context = contextFor({ ...API_KEY_REQUEST, method: 'PURGE' });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });

    // A declared family with no write scope is not an ungated route, so the
    // enforcement mode does not get a say: `warn` must not wave a POST through
    // to a read-only resource just because the flip is being staged.
    it.each(['enforce', 'warn', 'off'])(
      'refuses a write against a family that declares no write scope (%s)',
      (mode) => {
        process.env.API_SCOPE_ENFORCEMENT = mode;
        const guard = new ScopeGuard(
          reflectorFor(undefined, { read: ApiScope.ReportsRead, write: null }),
          new FakeCls({
            [CLS_API_KEY_ID]: 7,
            [CLS_API_KEY_SCOPES]: [ApiScope.ReportsRead],
          }) as any,
        );
        const context = contextFor({ ...API_KEY_REQUEST, method: 'POST' });

        expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
      },
    );

    it('lets an explicit @RequireScope override the derived scope', () => {
      // A POST that only queries: the method says write, the route says read.
      const guard = new ScopeGuard(
        reflectorFor(ApiScope.InvoicesRead, INVOICES),
        new FakeCls({
          [CLS_API_KEY_ID]: 7,
          [CLS_API_KEY_SCOPES]: [ApiScope.InvoicesRead],
        }) as any,
      );
      const context = contextFor({ ...API_KEY_REQUEST, method: 'POST' });

      expect(guard.canActivate(context)).toBe(true);
    });

    it('accepts a write scope as satisfying its read counterpart', () => {
      const guard = new ScopeGuard(
        reflectorFor(undefined, INVOICES),
        new FakeCls({
          [CLS_API_KEY_ID]: 7,
          [CLS_API_KEY_SCOPES]: [ApiScope.InvoicesWrite],
        }) as any,
      );
      expect(guard.canActivate(contextFor(API_KEY_REQUEST))).toBe(true);
    });
  });

  describe('the unscoped key', () => {
    it('lets a null scope list through, which is the legacy key', () => {
      const guard = new ScopeGuard(
        reflectorFor(undefined, INVOICES),
        new FakeCls({
          [CLS_API_KEY_ID]: 7,
          [CLS_API_KEY_SCOPES]: null,
        }) as any,
      );
      const context = contextFor({ ...API_KEY_REQUEST, method: 'DELETE' });

      expect(guard.canActivate(context)).toBe(true);
    });

    it('denies an empty scope list, which grants nothing on purpose', () => {
      const guard = new ScopeGuard(
        reflectorFor(undefined, INVOICES),
        new FakeCls({
          [CLS_API_KEY_ID]: 7,
          [CLS_API_KEY_SCOPES]: [],
        }) as any,
      );
      expect(() => guard.canActivate(contextFor(API_KEY_REQUEST))).toThrow(
        ForbiddenException,
      );
    });
  });

  describe('a scoped key on a route that declares no scope', () => {
    const ungated = () =>
      new ScopeGuard(
        reflectorFor(undefined, undefined),
        new FakeCls({
          [CLS_API_KEY_ID]: 7,
          [CLS_API_KEY_SCOPES]: [ApiScope.ReportsRead],
        }) as any,
      );

    it('refuses it under enforce, which is the whole point of the gate', () => {
      process.env.API_SCOPE_ENFORCEMENT = 'enforce';
      expect(() => ungated().canActivate(contextFor(API_KEY_REQUEST))).toThrow(
        ForbiddenException,
      );
    });

    it('allows it under warn, so the flip can be staged against live apps', () => {
      process.env.API_SCOPE_ENFORCEMENT = 'warn';
      expect(ungated().canActivate(contextFor(API_KEY_REQUEST))).toBe(true);
    });

    it('allows it under off, the original fail-open behaviour', () => {
      process.env.API_SCOPE_ENFORCEMENT = 'off';
      expect(ungated().canActivate(contextFor(API_KEY_REQUEST))).toBe(true);
    });

    it('defaults to warn when nothing is configured', () => {
      delete process.env.API_SCOPE_ENFORCEMENT;
      expect(ungated().canActivate(contextFor(API_KEY_REQUEST))).toBe(true);
    });

    // A route that says it is unscoped on purpose is not an accident the gate
    // should log or refuse. The marker is per handler, carries its reason,
    // and is checked by the coverage spec, so it is as visible as a scope.
    it('allows a @ScopeExempt handler under enforce without logging', () => {
      process.env.API_SCOPE_ENFORCEMENT = 'enforce';
      const guard = new ScopeGuard(
        reflectorFor(undefined, undefined, 'the app describes itself'),
        new FakeCls({
          [CLS_API_KEY_ID]: 7,
          [CLS_API_KEY_SCOPES]: [ApiScope.ReportsRead],
        }) as any,
      );
      const warn = jest
        .spyOn((guard as any).logger, 'warn')
        .mockImplementation(() => undefined);

      expect(guard.canActivate(contextFor(API_KEY_REQUEST))).toBe(true);
      expect(warn).not.toHaveBeenCalled();
    });

    it('does not let @ScopeExempt override an explicit @RequireScope', () => {
      process.env.API_SCOPE_ENFORCEMENT = 'off';
      const guard = new ScopeGuard(
        reflectorFor(ApiScope.InvoicesWrite, undefined, 'mistaken exemption'),
        new FakeCls({
          [CLS_API_KEY_ID]: 7,
          [CLS_API_KEY_SCOPES]: [ApiScope.ReportsRead],
        }) as any,
      );
      expect(() => guard.canActivate(contextFor(API_KEY_REQUEST))).toThrow(
        ForbiddenException,
      );
    });

    it('does not let @ScopeExempt override a derived family scope', () => {
      process.env.API_SCOPE_ENFORCEMENT = 'off';
      const guard = new ScopeGuard(
        reflectorFor(undefined, INVOICES, 'mistaken exemption'),
        new FakeCls({
          [CLS_API_KEY_ID]: 7,
          [CLS_API_KEY_SCOPES]: [ApiScope.ReportsRead],
        }) as any,
      );
      const context = contextFor({ ...API_KEY_REQUEST, method: 'POST' });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });
  });

  describe('failing closed', () => {
    it('refuses a scoped route reached without a principal', () => {
      const guard = new ScopeGuard(
        reflectorFor(undefined, INVOICES),
        new FakeCls({}) as any,
      );
      const context = contextFor({ ...API_KEY_REQUEST, user: undefined });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });

    it('refuses when the api key context could not be resolved', () => {
      const guard = new ScopeGuard(
        reflectorFor(undefined, INVOICES),
        new FakeCls({ [CLS_API_KEY_ID]: undefined }) as any,
      );
      expect(() => guard.canActivate(contextFor(API_KEY_REQUEST))).toThrow(
        ForbiddenException,
      );
    });
  });
});
