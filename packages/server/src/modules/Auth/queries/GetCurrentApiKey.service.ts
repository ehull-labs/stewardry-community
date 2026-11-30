import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { CLS_API_KEY_ID } from '@/common/types/Scopes';
import { ApiKeyModel } from '../models/ApiKey.model';

export interface CurrentApiKey {
  id: number;
  client: string | null;
  scopes: string[] | null;
  expiresAt: Date | null;
}

/**
 * Describes the API key the current request authenticated with, so a client
 * can tell what kind of key it holds. The key comes from the request itself,
 * never from a parameter, so a key can only ever see itself.
 */
@Injectable()
export class GetCurrentApiKeyService {
  constructor(
    private readonly clsService: ClsService,

    @Inject(ApiKeyModel.name)
    private readonly apiKeyModel: typeof ApiKeyModel,
  ) {}

  /**
   * @throws {NotFoundException} when the request didn't come in with a key.
   */
  public async getCurrentApiKey(): Promise<CurrentApiKey> {
    const keyId = this.clsService.get<number | undefined>(CLS_API_KEY_ID);
    const key = keyId ? await this.apiKeyModel.query().findById(keyId) : null;

    if (!key) {
      throw new NotFoundException('This request was not made with an API key.');
    }
    return {
      id: key.id,
      client: key.client ?? null,
      scopes: key.scopes ?? null,
      expiresAt: key.expiresAt ?? null,
    };
  }
}
