import { sanitizeResourceName } from '../Import/_utils';

/**
 * Resource names the export dialog sends whose model is named differently.
 * Everything else exports under its sanitised name (`sale_invoice` →
 * `SaleInvoice`).
 */
const EXPORT_RESOURCE_MODELS: Record<string, string> = {
  PaymentReceive: 'PaymentReceived',
  TaxRate: 'TaxRateModel',
};

/**
 * The model name an exported resource is registered under: its model meta,
 * its exportable service and its permission all use this one name.
 * @param {string} resourceName - The resource as the client sends it.
 */
export const resolveExportResource = (resourceName: string): string => {
  const sanitized = sanitizeResourceName(resourceName);

  return EXPORT_RESOURCE_MODELS[sanitized] ?? sanitized;
};
