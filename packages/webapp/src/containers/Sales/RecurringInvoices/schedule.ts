import type {
  RecurrenceUnit,
  RecurringInvoice,
  RecurringInvoiceAction,
  RecurringInvoiceBody,
} from '@bigcapital/sdk-ts';

/*
 * The pure parts of the recurring invoice screens: the frequency choices, how
 * a schedule reads, and how an invoice (saved, or still in the form) becomes a
 * recurring invoice body. The server owns the occurrence maths; these only
 * pick sensible defaults and describe what it will do.
 */

export type Frequency =
  | 'weekly'
  | 'monthly'
  | 'quarterly'
  | 'yearly'
  | 'custom';
export type Ends = 'never' | 'on_date' | 'after';

export const FREQUENCY_OPTIONS: Array<{ value: Frequency; text: string }> = [
  { value: 'weekly', text: 'Weekly' },
  { value: 'monthly', text: 'Monthly' },
  { value: 'quarterly', text: 'Quarterly' },
  { value: 'yearly', text: 'Yearly' },
  { value: 'custom', text: 'Custom' },
];

export const UNIT_OPTIONS: Array<{ value: RecurrenceUnit; text: string }> = [
  { value: 'week', text: 'Weeks' },
  { value: 'month', text: 'Months' },
  { value: 'year', text: 'Years' },
];

export const ACTION_OPTIONS: Array<{
  value: RecurringInvoiceAction;
  text: string;
  hint: string;
}> = [
  {
    value: 'draft',
    text: 'Save as draft',
    hint: 'Each invoice waits as a draft for you to check and send.',
  },
  {
    value: 'post',
    text: 'Post',
    hint: 'Each invoice is posted to the ledger but not sent.',
  },
  {
    value: 'post_and_email',
    text: 'Post and email',
    hint: 'Each invoice is posted and emailed to the customer, with the PDF, using your default invoice email.',
  },
];

const PRESETS: Record<
  Exclude<Frequency, 'custom'>,
  { unit: RecurrenceUnit; interval: number }
> = {
  weekly: { unit: 'week', interval: 1 },
  monthly: { unit: 'month', interval: 1 },
  quarterly: { unit: 'month', interval: 3 },
  yearly: { unit: 'year', interval: 1 },
};

export function frequencyToSchedule(
  frequency: Frequency,
  custom: { unit: RecurrenceUnit; interval: number },
): { unit: RecurrenceUnit; interval: number } {
  return frequency === 'custom' ? custom : PRESETS[frequency];
}

export function scheduleToFrequency(
  unit: RecurrenceUnit,
  interval: number,
): Frequency {
  const found = (Object.keys(PRESETS) as Array<keyof typeof PRESETS>).find(
    (key) => PRESETS[key].unit === unit && PRESETS[key].interval === interval,
  );
  return found ?? 'custom';
}

const UNIT_WORDS: Record<RecurrenceUnit, [string, string]> = {
  week: ['week', 'weeks'],
  month: ['month', 'months'],
  year: ['year', 'years'],
};

/** "Every month", "Every 3 months (quarterly)", "Every 2 weeks". */
export function describeSchedule(
  unit: RecurrenceUnit,
  interval: number,
): string {
  const [one, many] = UNIT_WORDS[unit];
  const every = interval === 1 ? `Every ${one}` : `Every ${interval} ${many}`;
  return unit === 'month' && interval === 3 ? `${every} (quarterly)` : every;
}

/** "Until 30 Nov 2027", "After 12 invoices", "No end date". */
export function describeEnd(
  endDate: string | null | undefined,
  invoicesLimit: number | null | undefined,
  formatDate: (date: string) => string = (date) => date,
): string {
  if (endDate) return `Until ${formatDate(endDate)}`;
  if (invoicesLimit) {
    return `After ${invoicesLimit} invoice${invoicesLimit === 1 ? '' : 's'}`;
  }
  return 'No end date';
}

export function describeDueDays(dueDays: number): string {
  if (!dueDays) return 'Due on receipt';
  return `Due ${dueDays} day${dueDays === 1 ? '' : 's'} after the invoice date`;
}

/** YYYY-MM-DD of a calendar date, with no time zone in the way. */
function formatDate(year: number, month: number, day: number): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)}`;
}

/**
 * The date one period after `date`, with month ends kept at the month's last
 * day (31 Jan + 1 month is 28 Feb), as the server's schedule does.
 */
export function addPeriod(
  date: string,
  unit: RecurrenceUnit,
  interval: number,
): string {
  const [year, month, day] = date.slice(0, 10).split('-').map(Number);
  if (unit === 'week') {
    const moved = new Date(Date.UTC(year, month - 1, day + 7 * interval));
    return moved.toISOString().slice(0, 10);
  }
  const months = unit === 'year' ? 12 * interval : interval;
  const index = year * 12 + (month - 1) + months;
  const toYear = Math.floor(index / 12);
  const toMonth = (index % 12) + 1;
  const lastDay = new Date(Date.UTC(toYear, toMonth, 0)).getUTCDate();
  return formatDate(toYear, toMonth, Math.min(day, lastDay));
}

/**
 * The start date "Make recurring" suggests for an existing invoice: one period
 * after its invoice date, since the original is not the first occurrence. A
 * start date can't be in the past, so it is never earlier than today.
 */
export function suggestedStartDate(
  invoiceDate: string | null | undefined,
  unit: RecurrenceUnit,
  interval: number,
  today: string,
): string {
  if (!invoiceDate) return today;
  const next = addPeriod(invoiceDate, unit, interval);
  return next < today ? today : next;
}

/** The due days an invoice's own dates imply, never below 0. */
export function dueDaysBetween(
  invoiceDate: string | null | undefined,
  dueDate: string | null | undefined,
): number {
  if (!invoiceDate || !dueDate) return 0;
  const toDays = (date: string) => {
    const [y, m, d] = date.slice(0, 10).split('-').map(Number);
    return Date.UTC(y, m - 1, d) / 86_400_000;
  };
  return Math.max(0, Math.min(365, toDays(dueDate) - toDays(invoiceDate)));
}

/** The parts of a recurring invoice body that come from the invoice itself. */
export type RecurringInvoiceContent = Omit<
  RecurringInvoiceBody,
  | 'action'
  | 'dueDays'
  | 'unit'
  | 'interval'
  | 'startDate'
  | 'endDate'
  | 'invoicesLimit'
>;

interface InvoiceLike {
  customerId?: number | string | null;
  branchId?: number | string | null;
  warehouseId?: number | string | null;
  projectId?: number | string | null;
  pdfTemplateId?: number | string | null;
  referenceNo?: string | null;
  invoiceMessage?: string | null;
  termsConditions?: string | null;
  isInclusiveTax?: boolean | null;
  discount?: number | string | null;
  discountType?: string | null;
  adjustment?: number | string | null;
  entries?: Array<{
    itemId?: number | string | null;
    description?: string | null;
    quantity?: number | string | null;
    rate?: number | string | null;
    discount?: number | string | null;
    discountType?: string | null;
    taxRateId?: number | string | null;
    warehouseId?: number | string | null;
    projectId?: number | string | null;
  }> | null;
}

const toId = (value: unknown): number | undefined => {
  const n = Number(value);
  return value === '' || value == null || !Number.isFinite(n) || n <= 0
    ? undefined
    : n;
};
const toNumber = (value: unknown): number | undefined => {
  if (value === '' || value == null) return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
};
const toText = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value : undefined;
const toDiscountType = (value: unknown): 'percentage' | 'amount' | undefined =>
  value === 'percentage' || value === 'amount' ? value : undefined;

/**
 * Copies an invoice, saved or still in the form, into the content of a
 * recurring invoice. Lines without an item or a quantity are left out, as the
 * invoice form leaves them out when it saves.
 */
export function contentFromInvoice(
  invoice: InvoiceLike,
): RecurringInvoiceContent {
  const entries = (invoice.entries ?? [])
    .filter((entry) => toId(entry.itemId) && toNumber(entry.quantity))
    .map((entry, index) => ({
      index: index + 1,
      itemId: toId(entry.itemId) as number,
      description: toText(entry.description),
      quantity: toNumber(entry.quantity) as number,
      rate: toNumber(entry.rate) ?? 0,
      discount: toNumber(entry.discount),
      discountType: toDiscountType(entry.discountType),
      taxRateId: toId(entry.taxRateId),
      warehouseId: toId(entry.warehouseId),
      projectId: toId(entry.projectId),
    }));

  return {
    customerId: toId(invoice.customerId) as number,
    entries,
    branchId: toId(invoice.branchId),
    warehouseId: toId(invoice.warehouseId),
    projectId: toId(invoice.projectId),
    pdfTemplateId: toId(invoice.pdfTemplateId),
    referenceNo: toText(invoice.referenceNo),
    invoiceMessage: toText(invoice.invoiceMessage),
    termsConditions: toText(invoice.termsConditions),
    isInclusiveTax: !!invoice.isInclusiveTax,
    discount: toNumber(invoice.discount),
    discountType: toDiscountType(invoice.discountType),
    adjustment: toNumber(invoice.adjustment),
  };
}

/** A saved recurring invoice's own content, for an edit that keeps it. */
export function contentFromProfile(
  profile: RecurringInvoice,
): RecurringInvoiceContent {
  return contentFromInvoice(profile as unknown as InvoiceLike);
}

/**
 * Roughly what each invoice will come to: the lines after their discounts
 * and tax, less the document discount, plus the adjustment. The invoice
 * itself is the exact figure.
 */
export function profileAmount(profile: RecurringInvoice): number {
  const lines = (profile.entries ?? []).reduce(
    (sum, entry) =>
      sum + (entry.total ?? entry.amount ?? entry.quantity * entry.rate),
    0,
  );
  const discount = profile.discount
    ? profile.discountType === 'percentage'
      ? (lines * profile.discount) / 100
      : profile.discount
    : 0;
  return lines - discount + (profile.adjustment ?? 0);
}

/**
 * A saved recurring invoice's schedule as it is, for an edit that changes only
 * the content.
 */
export function scheduleOfProfile(
  profile: RecurringInvoice,
): Omit<RecurringInvoiceBody, keyof RecurringInvoiceContent> {
  return {
    unit: profile.unit,
    interval: profile.interval,
    startDate: profile.startDate,
    endDate: profile.endDate ?? null,
    invoicesLimit: profile.invoicesLimit ?? null,
    action: profile.action,
    dueDays: profile.dueDays ?? 0,
  };
}
