import * as moment from 'moment';

/** ISO first so an already-normalised value stays as it is. */
const DAY_FIRST_FORMATS = [
  'DD/MM/YYYY',
  'DD-MM-YYYY',
  'DD.MM.YYYY',
  'DD MMM YYYY',
  'DD MMMM YYYY',
  'DD/MM/YY',
  'DD-MM-YY',
  'DD.MM.YY',
  'DD-MMM-YYYY',
  'DD-MMM-YY',
  'DD MMM YY',
];

/*
 * Strict parsing needs the digit count to match the token, so each day-first
 * format is listed in both its zero-padded (26/03/2024) and unpadded
 * (1/2/2024) spelling.
 */
const DATE_FORMATS = [
  'YYYY-MM-DD',
  ...DAY_FIRST_FORMATS,
  ...DAY_FIRST_FORMATS.map((f) =>
    f.replace('DD', 'D').replace(/(?<!M)MM(?!M)/, 'M'),
  ),
];

/** Excel's day 1 is 1900-01-01, counted from 1899-12-30 because of the 1900 leap-year bug. */
const EXCEL_EPOCH = moment.utc('1899-12-30', 'YYYY-MM-DD');

/**
 * Normalises a bank statement date to YYYY-MM-DD.
 *
 * Accepts ISO, the day-first forms UK banks export (26/03/2024, 26-03-2024,
 * 26.03.2024, 26 Mar 2024, 26/03/24) and Excel serial numbers from xlsx
 * uploads. Ambiguous numeric dates are read day-first.
 *
 * @returns the normalised date; `undefined` for an empty or missing value;
 *   the input unchanged when it cannot be read, so validation reports it.
 */
export const parseBankDate = (
  value: string | number | null | undefined,
): string | undefined => {
  if (value === null || value === undefined) return undefined;

  if (typeof value === 'number') {
    return fromExcelSerial(value) ?? String(value);
  }
  const text = String(value).trim();
  if (text === '') return undefined;

  if (/^\d{1,6}$/.test(text)) {
    return fromExcelSerial(Number(text)) ?? text;
  }
  const parsed = moment(text, DATE_FORMATS, true);

  return parsed.isValid() ? parsed.format('YYYY-MM-DD') : text;
};

const fromExcelSerial = (serial: number): string | undefined => {
  if (!Number.isInteger(serial) || serial < 1 || serial > 2958465) {
    return undefined;
  }
  return EXCEL_EPOCH.clone().add(serial, 'days').format('YYYY-MM-DD');
};
