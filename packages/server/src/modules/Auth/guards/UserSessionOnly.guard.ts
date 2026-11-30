import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { getAuthApiKey } from '../Auth.utils';

/**
 * Refuses a route to API keys, leaving it to a signed-in person.
 *
 * `MixedAuthGuard` accepts either a session token or an API key, and a route
 * that wants only the first has no way to say so: leaving off `@RequireScope`
 * does not restrict anything, it only means `ScopeGuard` has nothing to check.
 * A route documented as "not for apps" was therefore open to every key in the
 * tenant, and the comment saying otherwise was the only thing enforcing it.
 *
 * This asks the same question `MixedAuthGuard` asked when it decided which
 * authenticator to run — the same helper, on the same header — so the two
 * cannot come to different conclusions about what an API key is.
 *
 * If an app ever does need one of these routes, the answer is a scope of its
 * own (`company_profiles:verify` and the like) rather than removing this: a
 * key that was granted "read the organisation" should not thereby be able to
 * spend a rate limit or overwrite what the register said.
 */
@Injectable()
export class UserSessionOnlyGuard implements CanActivate {
  /**
   * @param {ExecutionContext} context - The execution context.
   * @returns {boolean} True when the caller is a signed-in user.
   * @throws {ForbiddenException} When the caller authenticated with an API key.
   */
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const apiKey = getAuthApiKey(request?.headers?.authorization || '');

    if (apiKey) {
      throw new ForbiddenException(
        'This action is for a signed-in user of the organisation, not for an ' +
          'application. API keys cannot perform it.',
      );
    }

    return true;
  }
}
