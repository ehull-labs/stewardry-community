import { ForbiddenException } from '@nestjs/common';
import { AuthApiKeyPrefix } from '../Auth.constants';
import { UserSessionOnlyGuard } from './UserSessionOnly.guard';

const contextWith = (authorization?: string) =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({ headers: authorization ? { authorization } : {} }),
    }),
  }) as any;

/**
 * That a route marked for people is closed to applications.
 *
 * The gap this covers is quiet: leaving `@RequireScope` off a route restricts
 * nothing, so a handler documented as "not for apps" was reachable by every
 * API key in the tenant, and only the comment said otherwise.
 */
describe('UserSessionOnlyGuard', () => {
  const guard = new UserSessionOnlyGuard();
  const key = `${AuthApiKeyPrefix}livekey123`;

  it('lets a signed-in user through', () => {
    expect(
      guard.canActivate(contextWith('Bearer eyJhbGciOiJIUzM4NCJ9.x.y')),
    ).toBe(true);
  });

  it('lets a request with no authorization header reach the auth layer', () => {
    // Not this guard's job to authenticate; MixedAuthGuard has already run.
    expect(guard.canActivate(contextWith())).toBe(true);
  });

  it('refuses an API key', () => {
    expect(() => guard.canActivate(contextWith(`Bearer ${key}`))).toThrow(
      ForbiddenException,
    );
  });

  it('refuses an API key however the scheme is cased or spaced', () => {
    // MixedAuthGuard routes on the same helper, so anything it would treat as
    // a key must be refused here — otherwise the two disagree and the gap
    // reopens in exactly the shape it had before.
    for (const header of [`bearer ${key}`, `BEARER   ${key}`, key]) {
      expect(() => guard.canActivate(contextWith(header))).toThrow(
        ForbiddenException,
      );
    }
  });
});
