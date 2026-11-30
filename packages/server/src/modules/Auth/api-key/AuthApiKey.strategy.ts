import { HeaderAPIKeyStrategy } from 'passport-headerapikey';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable } from '@nestjs/common';
import { SystemUser } from '@/modules/System/models/SystemUser';
import { AuthApiKeyAuthorizeService } from '../commands/AuthApiKeyAuthorization.service';

@Injectable()
export class ApiKeyStrategy extends PassportStrategy(
  HeaderAPIKeyStrategy,
  'apiKey',
) {
  constructor(
    private readonly authApiKeyAuthorizeService: AuthApiKeyAuthorizeService,
  ) {
    super(
      {
        header: 'Authorization',
        prefix: 'Bearer ',
      },
      false,
    );
  }

  /**
   * Validates the given api key and hands passport the authenticated principal.
   * Returning the system user (instead of a boolean) is what makes `request.user`
   * carry a real id for the downstream authorization guards.
   * @param {string} apiKey - The plaintext api key extracted from the header.
   * @returns {Promise<SystemUser>} The system user owning the given api key.
   */
  validate(apiKey: string): Promise<SystemUser> {
    return this.authApiKeyAuthorizeService.authorize(apiKey);
  }
}
