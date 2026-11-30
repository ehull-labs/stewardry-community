import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { CLS_APP_INSTALLATION_ID } from '@/common/types/Scopes';
import { getAuthApiKey } from '@/modules/Auth/Auth.utils';

/**
 * Refuses a marketplace app installation's own key, whatever scopes it holds.
 *
 * Signing a launch vouches for the organisation into another app's interface.
 * A person may do that from the webapp, or with a key they made for
 * themselves and granted `apps:launch` (a desktop app's device key, say);
 * `ScopeGuard` checks that scope. An app must never be able to, or it could
 * open other apps in the organisation's name. Apps cannot request
 * `apps:launch` in the first place, so this is the second lock on the door.
 *
 * It runs after `MixedAuthGuard` has authenticated the request, and is applied
 * per route with `@UseGuards(NotAnAppKeyGuard)`.
 */
@Injectable()
export class NotAnAppKeyGuard implements CanActivate {
  /**
   * @param {ClsService} clsService - The continuation local storage service.
   */
  constructor(private readonly clsService: ClsService) {}

  /**
   * @param {ExecutionContext} context - The execution context.
   * @returns {boolean} True when the request may proceed.
   * @throws {ForbiddenException} When the request holds no principal, or it
   *   authenticated with an app installation's key.
   */
  public canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();

    if (!request?.user) {
      throw new ForbiddenException(
        'The route requires an authenticated caller.',
      );
    }
    const apiKey = getAuthApiKey(request.headers?.authorization || '');
    if (!apiKey) {
      return true;
    }
    if (this.clsService.get(CLS_APP_INSTALLATION_ID)) {
      throw new ForbiddenException('An app cannot open other apps.');
    }
    return true;
  }
}
