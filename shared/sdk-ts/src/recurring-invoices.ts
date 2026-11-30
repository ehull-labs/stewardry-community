import type { ApiFetcher } from './fetch-utils';
import { paths } from './schema';
import { OpForPath, OpRequestBody } from './utils';

export const RECURRING_INVOICES_ROUTES = {
  LIST: '/api/recurring-invoices',
  BY_ID: '/api/recurring-invoices/{id}',
  PAUSE: '/api/recurring-invoices/{id}/pause',
  RESUME: '/api/recurring-invoices/{id}/resume',
  RUN_NOW: '/api/recurring-invoices/{id}/run-now',
  INVOICES: '/api/recurring-invoices/{id}/invoices',
} as const satisfies Record<string, keyof paths>;

export type RecurringInvoiceBody = OpRequestBody<
  OpForPath<typeof RECURRING_INVOICES_ROUTES.LIST, 'post'>
>;

export type RecurringInvoiceAction = RecurringInvoiceBody['action'];
export type RecurrenceUnit = RecurringInvoiceBody['unit'];
export type RecurringInvoiceStatus = 'active' | 'paused' | 'finished';
export type RecurringOccurrenceStatus = 'generated' | 'failed';

/** One saved line of a recurring invoice. */
export interface RecurringInvoiceLine {
  id: number;
  index: number;
  itemId: number;
  description: string | null;
  quantity: number;
  rate: number;
  discount: number | null;
  discountType: 'percentage' | 'amount' | null;
  taxRateId: number | null;
  warehouseId: number | null;
  projectId: number | null;
  amount?: number;
  total?: number;
  /** Only on a single recurring invoice. */
  item?: { id: number; name: string };
}

/** One scheduled date of a recurring invoice, once it has been tried. */
export interface RecurringInvoiceOccurrence {
  id: number;
  profileId: number;
  occurrenceDate: string;
  status: RecurringOccurrenceStatus;
  saleInvoiceId: number | null;
  failureReason: string | null;
  createdAt: string;
}

/**
 * A recurring invoice (Recurring Profile): a saved invoice and a schedule.
 * The API declares no response schema for it, so it is written out here.
 */
export interface RecurringInvoice {
  id: number;
  customerId: number;
  currencyCode: string;
  branchId: number | null;
  warehouseId: number | null;
  projectId: number | null;
  pdfTemplateId: number | null;
  referenceNo: string | null;
  invoiceMessage: string | null;
  termsConditions: string | null;
  isInclusiveTax: boolean;
  discount: number | null;
  discountType: 'percentage' | 'amount' | null;
  adjustment: number | null;
  action: RecurringInvoiceAction;
  dueDays: number;
  unit: RecurrenceUnit;
  interval: number;
  startDate: string;
  endDate: string | null;
  invoicesLimit: number | null;
  status: RecurringInvoiceStatus;
  nextOccurrenceIndex: number;
  nextOccurrenceDate: string | null;
  invoicesMade: number;
  createdAt: string;
  updatedAt: string;
  entries?: RecurringInvoiceLine[];
  customer?: { id: number; displayName: string; email?: string | null };
  /** Newest first; only on a single recurring invoice. */
  occurrences?: RecurringInvoiceOccurrence[];
}

/** A generated invoice, as the invoices table holds it. */
export interface RecurringGeneratedInvoice {
  id: number;
  invoiceNo: string | null;
  invoiceDate: string;
  dueDate: string;
  deliveredAt: string | null;
  currencyCode: string;
  recurringProfileId: number | null;
  [key: string]: unknown;
}

export interface RecurringInvoicesListResponse {
  recurringInvoices: RecurringInvoice[];
}

export async function fetchRecurringInvoices(
  fetcher: ApiFetcher,
): Promise<RecurringInvoicesListResponse> {
  const get = fetcher
    .path(RECURRING_INVOICES_ROUTES.LIST)
    .method('get')
    .create();
  const { data } = await get({});
  return data as unknown as RecurringInvoicesListResponse;
}

export async function fetchRecurringInvoice(
  fetcher: ApiFetcher,
  id: number,
): Promise<RecurringInvoice> {
  const get = fetcher
    .path(RECURRING_INVOICES_ROUTES.BY_ID)
    .method('get')
    .create();
  const { data } = await get({ id });
  return data as unknown as RecurringInvoice;
}

export async function createRecurringInvoice(
  fetcher: ApiFetcher,
  values: RecurringInvoiceBody,
): Promise<RecurringInvoice> {
  const post = fetcher
    .path(RECURRING_INVOICES_ROUTES.LIST)
    .method('post')
    .create();
  const { data } = await post(values);
  return data as unknown as RecurringInvoice;
}

export async function editRecurringInvoice(
  fetcher: ApiFetcher,
  id: number,
  values: RecurringInvoiceBody,
): Promise<RecurringInvoice> {
  const put = fetcher
    .path(RECURRING_INVOICES_ROUTES.BY_ID)
    .method('put')
    .create();
  const { data } = await put({ id, ...values });
  return data as unknown as RecurringInvoice;
}

export async function deleteRecurringInvoice(
  fetcher: ApiFetcher,
  id: number,
): Promise<void> {
  const del = fetcher
    .path(RECURRING_INVOICES_ROUTES.BY_ID)
    .method('delete')
    .create();
  await del({ id });
}

export async function pauseRecurringInvoice(
  fetcher: ApiFetcher,
  id: number,
): Promise<RecurringInvoice> {
  const post = fetcher
    .path(RECURRING_INVOICES_ROUTES.PAUSE)
    .method('post')
    .create();
  const { data } = await post({ id });
  return data as unknown as RecurringInvoice;
}

export async function resumeRecurringInvoice(
  fetcher: ApiFetcher,
  id: number,
): Promise<RecurringInvoice> {
  const post = fetcher
    .path(RECURRING_INVOICES_ROUTES.RESUME)
    .method('post')
    .create();
  const { data } = await post({ id });
  return data as unknown as RecurringInvoice;
}

/** Makes the most recent failed occurrence now; returns that occurrence. */
export async function runRecurringInvoiceNow(
  fetcher: ApiFetcher,
  id: number,
): Promise<RecurringInvoiceOccurrence> {
  const post = fetcher
    .path(RECURRING_INVOICES_ROUTES.RUN_NOW)
    .method('post')
    .create();
  const { data } = await post({ id });
  return data as unknown as RecurringInvoiceOccurrence;
}

export async function fetchRecurringGeneratedInvoices(
  fetcher: ApiFetcher,
  id: number,
): Promise<{ saleInvoices: RecurringGeneratedInvoice[] }> {
  const get = fetcher
    .path(RECURRING_INVOICES_ROUTES.INVOICES)
    .method('get')
    .create();
  const { data } = await get({ id });
  return data as unknown as { saleInvoices: RecurringGeneratedInvoice[] };
}
