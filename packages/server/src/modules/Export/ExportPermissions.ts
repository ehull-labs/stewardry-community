import { AbilitySubject } from '@/modules/Roles/Roles.types';
import { resolveExportResource } from './ExportResources';

/**
 * The role permission that guards exporting each resource: exporting a list
 * needs the same "View" permission as reading it. Keyed by the model
 * name the resource resolves to; a resource missing here cannot be
 * exported at all, so a new exportable resource stays closed until someone
 * maps it.
 */
const EXPORT_RESOURCE_SUBJECTS: Record<string, AbilitySubject> = {
  Account: AbilitySubject.Account,
  Item: AbilitySubject.Item,
  ItemCategory: AbilitySubject.Item,
  Customer: AbilitySubject.Customer,
  Vendor: AbilitySubject.Vendor,
  SaleInvoice: AbilitySubject.SaleInvoice,
  SaleEstimate: AbilitySubject.SaleEstimate,
  SaleReceipt: AbilitySubject.SaleReceipt,
  CreditNote: AbilitySubject.CreditNote,
  PaymentReceived: AbilitySubject.PaymentReceive,
  Bill: AbilitySubject.Bill,
  BillPayment: AbilitySubject.PaymentMade,
  VendorCredit: AbilitySubject.VendorCredit,
  Expense: AbilitySubject.Expense,
  ManualJournal: AbilitySubject.ManualJournal,
  TaxRateModel: AbilitySubject.TaxRate,
};

export const EXPORT_PERMISSION_ACTION = 'View';

export const getExportPermissionSubject = (
  resourceName: string,
): AbilitySubject | undefined =>
  resourceName
    ? EXPORT_RESOURCE_SUBJECTS[resolveExportResource(resourceName)]
    : undefined;
