import { Inject, Injectable } from '@nestjs/common';
import { ApiKeyModel } from '../models/ApiKey.model';
import { GetApiKeysTransformer } from './GetApiKeys.transformer';
import { TransformerInjectable } from '@/modules/Transformer/TransformerInjectable.service';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { ApiKeyUsageLogService } from '../scopes/ApiKeyUsageLog.service';
import { NotFoundException } from '@nestjs/common';

@Injectable()
export class GetApiKeysService {
  constructor(
    private readonly injectableTransformer: TransformerInjectable,
    private readonly tenancyContext: TenancyContext,
    private readonly usageLog: ApiKeyUsageLogService,

    @Inject(ApiKeyModel.name)
    private readonly apiKeyModel: typeof ApiKeyModel,
  ) {}

  /**
   * Retrieves the api keys of the current tenant, revoked and expired ones
   * included. Hiding them made the list a snapshot of what is live; a key
   * that was revoked is exactly what someone auditing an incident is looking
   * for, and the row carries `revoked`/`expired` so the UI can strike it out
   * rather than pretend it never existed.
   *
   * Neither the key digest nor the legacy plaintext key is ever selected.
   * @returns {Promise<ApiKeyListItemDto[]>} The transformed api keys.
   */
  async getApiKeys() {
    const tenant = await this.tenancyContext.getTenant();
    const apiKeys = await this.apiKeyModel
      .query()
      .modify('publicColumns')
      .where({ tenantId: tenant.id })
      .orderBy('createdAt', 'desc');

    return this.injectableTransformer.transform(
      apiKeys,
      new GetApiKeysTransformer(),
    );
  }

  /**
   * Retrieves the recent calls made with one api key.
   *
   * The key is resolved against the current tenant first: the log is keyed by
   * api key id alone, so without this check an id from another organization
   * would read that organization's traffic.
   * @param {number} apiKeyId - The api key to read.
   * @returns {Promise<ApiKeyUsageEntry[]>} The recorded calls, newest first.
   */
  async getApiKeyUsage(apiKeyId: number) {
    const tenant = await this.tenancyContext.getTenant();

    const apiKey = await this.apiKeyModel
      .query()
      .findOne({ id: apiKeyId, tenantId: tenant.id });

    if (!apiKey) {
      throw new NotFoundException('API key not found.');
    }
    return this.usageLog.recent(apiKeyId);
  }
}
