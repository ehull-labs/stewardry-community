import { useMemo } from 'react';
import { useCurrentOrganizationMetadata } from '@/hooks/query';
import { momentFormatter } from '@/utils';

export const DEFAULT_DATE_FORMAT = 'DD MMM YYYY';

/**
 * The `formatDate`, `parseDate` and `placeholder` props for a date input in
 * the given organisation date format (a moment format string). Typed dates
 * are parsed in that format, so a UK organisation's 01/02/2026 is 1 February,
 * not 2 January as `new Date(str)` would read it.
 */
export function dateInputFormatter(dateFormat?: string | null) {
  return momentFormatter(dateFormat || DEFAULT_DATE_FORMAT);
}

/**
 * Returns the formatter props (`formatDate`, `parseDate`, `placeholder`) for
 * date inputs based on the current organisation's configured date format.
 */
export function useDateInputFormatter() {
  const metadata = useCurrentOrganizationMetadata();
  const dateFormat = metadata?.dateFormat;

  return useMemo(() => dateInputFormatter(dateFormat), [dateFormat]);
}
