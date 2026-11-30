import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { CLS_API_KEY_ID } from '@/common/types/Scopes';
import { getAuthApiKey } from '@/modules/Auth/Auth.utils';

/**
 * Refuses API key traffic outright on routes that must only ever be driven by
 * a human's first-party (JWT) session: credential management (a key that could
 * mint or revoke keys could widen itself or kill a rival integration's),
 * marketplace app/installation management, and destructive organization
 * operations. Scopes alone cannot express "no key, ever", so the surface is
 * closed to key traffic entirely.
 *
 * It runs after `MixedAuthGuard` has authenticated the request, and is applied
 * per route or controller with `@UseGuards(FirstPartySessionGuard)`.
 */
@Injectable()
export class FirstPartySessionGuard implements CanActivate {
  /**
   * @param {ClsService} clsService - The continuation local storage service.
   */
  constructor(private readonly clsService: ClsService) {}

  /**
   * Determines whether the request comes from a first-party session rather
   * than an API key.
   * @param {ExecutionContext} context - The execution context.
   * @returns {boolean} True when the request may proceed.
   * @throws {ForbiddenException} When the request holds no principal, or it
   *   authenticated with an API key.
   */
  public canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();

    // The principal comes from the request, not from ambient CLS, so a guard
    // ordering mistake fails closed instead of waving the caller through.
    if (!request?.user) {
      throw new ForbiddenException(
        'The route requires an authenticated first-party session.',
      );
    }
    const apiKey = getAuthApiKey(request.headers?.authorization || '');
    const apiKeyId = this.clsService.get(CLS_API_KEY_ID);

    // Either signal is enough: the credential on the request, and the key
    // context the api key authorization service publishes.
    if (apiKey || apiKeyId) {
      throw new ForbiddenException(
        'An API key may not perform this operation, ' +
          'only a first-party session may.',
      );
    }
    return true;
  }
}
