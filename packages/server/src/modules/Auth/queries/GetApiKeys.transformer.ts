import { Transformer } from '@/modules/Transformer/Transformer';

export class GetApiKeysTransformer extends Transformer {
  public includeAttributes = (): string[] => {
    return ['token'];
  };

  public excludeAttributes = (): string[] => {
    return ['tenantId', 'key', 'keyHash', 'keyPrefix'];
  };

  /**
   * Non-secret preview of the api key, derived from the stored lookup prefix.
   * @param apiKey - The api key model.
   * @returns {string}
   */
  public token(apiKey) {
    return apiKey.keyPrefix ? `${apiKey.keyPrefix}...` : '';
  }
}
