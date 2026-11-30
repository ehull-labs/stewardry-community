import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { CLS_APP_INSTALLATION_ID } from '@/common/types/Scopes';
import { NotAnAppKeyGuard } from './NotAnAppKey.guard';

function contextFor(request: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function clsWith(installationId: number | null): ClsService {
  return {
    get: (key: string) =>
      key === CLS_APP_INSTALLATION_ID ? installationId : undefined,
  } as unknown as ClsService;
}

describe('NotAnAppKeyGuard', () => {
  it('lets a first-party session through', () => {
    const guard = new NotAnAppKeyGuard(clsWith(null));
    const request = {
      user: { id: 1 },
      headers: { authorization: 'Bearer eyJhbGciOi.jwt.token' },
    };
    expect(guard.canActivate(contextFor(request))).toBe(true);
  });

  it("lets a person's own key through (ScopeGuard checks apps:launch)", () => {
    const guard = new NotAnAppKeyGuard(clsWith(null));
    const request = {
      user: { id: 1 },
      headers: { authorization: 'Bearer bc_personal_device_key' },
    };
    expect(guard.canActivate(contextFor(request))).toBe(true);
  });

  it("refuses an app installation's own key", () => {
    const guard = new NotAnAppKeyGuard(clsWith(3));
    const request = {
      user: { id: 1 },
      headers: { authorization: 'Bearer bc_installation_key' },
    };
    expect(() => guard.canActivate(contextFor(request))).toThrow(
      ForbiddenException,
    );
  });

  it('refuses a request with no principal', () => {
    const guard = new NotAnAppKeyGuard(clsWith(null));
    expect(() => guard.canActivate(contextFor({ headers: {} }))).toThrow(
      ForbiddenException,
    );
  });
});
