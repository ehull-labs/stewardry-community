export const RECURRING_INVOICES = 'RECURRING_INVOICES';
export const RECURRING_INVOICE = 'RECURRING_INVOICE';
export const RECURRING_INVOICE_INVOICES = 'RECURRING_INVOICE_INVOICES';

export const recurringInvoicesKeys = {
  all: () => [RECURRING_INVOICES] as const,
  list: () => [RECURRING_INVOICES, 'list'] as const,
  detail: (id: number | null | undefined) => [RECURRING_INVOICE, id] as const,
  invoices: (id: number | null | undefined) =>
    [RECURRING_INVOICE_INVOICES, id] as const,
};
