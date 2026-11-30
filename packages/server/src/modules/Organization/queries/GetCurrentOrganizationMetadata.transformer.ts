import { TaxIdentifierFields } from '@/modules/Auth/scopes/TaxIdentifiersAccess';
import { Transformer } from '@/modules/Transformer/Transformer';

export class GetCurrentOrganizationMetadataTransformer extends Transformer {
  /**
   * Include these attributes in the metadata response.
   * @returns {string[]}
   */
  public includeAttributes = (): string[] => {
    return ['logoUri'];
  };

  /**
   * Leaves out the tax identifiers for a caller without the tax identifiers
   * scope; `organization:read` alone does not reach them.
   * @returns {string[]}
   */
  public excludeAttributes = (): string[] => {
    return this.options?.omitTaxIdentifiers ? [...TaxIdentifierFields] : [];
  };

  /**
   * Logo URI (presigned or public URL) for display.
   * Provided via options from the service after resolving logoKey.
   * @returns {string | null}
   */
  public logoUri = (): string | null => {
    return this.options?.logoUri ?? null;
  };
}
