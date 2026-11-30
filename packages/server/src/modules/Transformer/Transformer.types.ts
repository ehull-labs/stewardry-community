import { I18nService } from 'nestjs-i18n';
import { TenantMetadata } from '../System/models/TenantMetadataModel';

export interface TransformerContext {
  /**
   * Null only on tenant-agnostic routes, such as the workspace list, which
   * run before a workspace is chosen and carry no `organization-id` header.
   */
  organization: TenantMetadata | null;
  i18n: I18nService;
  exportAls: Record<string, any>;
}
