import moment from 'moment';
import React from 'react';
import intl from 'react-intl-universal';

interface FormatDateProps {
  value: string | Date | undefined | null;
  format?: string;
}

/**
 * Format the given date.
 *
 * A missing value renders as nothing rather than as a date. `moment(undefined)`
 * returns *now*, so without this guard a field that failed to arrive — a
 * renamed key, a casing mismatch at the serializer boundary — renders as
 * today's date and reads as real data. That is exactly how the api keys table
 * showed every key as generated today whatever its actual age.
 */
export function FormatDate({ value, format = 'YYYY MMM DD' }: FormatDateProps) {
  const localizedFormat = intl.get(`date_formats.${format}`);

  if (value === null || value === undefined || value === '') {
    return null;
  }
  return <>{moment(value).format(localizedFormat)}</>;
}

interface FormatDateCellProps {
  value: string | Date | undefined | null;
  column: { formatDate?: { format?: string } };
}

/**
 * Format date table cell.
 */
export function FormatDateCell({
  value,
  column: { formatDate },
}: FormatDateCellProps) {
  return <FormatDate value={value} {...formatDate} />;
}
