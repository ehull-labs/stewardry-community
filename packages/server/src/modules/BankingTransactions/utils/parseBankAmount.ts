/**
 * Parses a money value as written in a bank statement export.
 *
 * Accepts the shapes UK banks put in CSV files: currency symbols
 * ("£1,234.56"), accounting negatives ("(12.50)"), CR/DR suffixes
 * ("12.50 CR" is money in, "12.50 DR" is money out), thousands separators
 * (comma, space or dot) and either "." or "," as the decimal mark.
 *
 * @returns the number; `undefined` for an empty or missing value;
 *   `NaN` for text that is not a number.
 */
export const parseBankAmount = (
  value: string | number | null | undefined,
): number | undefined => {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'number') return value;

  let text = String(value).trim();
  if (text === '') return undefined;

  let negative = false;

  // Accounting notation: (12.50) means -12.50.
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1).trim();
  }
  // Credit/debit suffix: CR is money in, DR is money out.
  const crdr = text.match(/^(.*?)\s*(CR|DR)$/i);
  if (crdr) {
    text = crdr[1].trim();
    if (crdr[2].toUpperCase() === 'DR') negative = !negative;
  }
  // Currency symbols and ISO codes, wherever they sit.
  text = text.replace(/[£$€]|GBP|USD|EUR/gi, '').trim();

  // Sign.
  if (text.startsWith('-')) {
    negative = !negative;
    text = text.slice(1).trim();
  } else if (text.startsWith('+')) {
    text = text.slice(1).trim();
  }
  if (!/^[\d.,\s]+$/.test(text) || !/\d/.test(text)) return NaN;

  const digits = normaliseSeparators(text);
  if (digits === null) return NaN;

  const parsed = Number(digits);
  if (Number.isNaN(parsed)) return NaN;

  return negative ? -parsed : parsed;
};

/**
 * Reduces a digit string with any mix of ".", "," and space separators to a
 * plain `1234.56` form, or `null` when the separators make no sense.
 */
const normaliseSeparators = (text: string): string | null => {
  const compact = text.replace(/\s+/g, '');
  const dots = (compact.match(/\./g) || []).length;
  const commas = (compact.match(/,/g) || []).length;

  if (dots > 1 && commas > 1) return null;
  if (dots === 0 && commas === 0) return compact;

  // Both present: the last one is the decimal mark.
  if (dots > 0 && commas > 0) {
    if (dots > 1 || commas > 1) return null;
    const lastDot = compact.lastIndexOf('.');
    const lastComma = compact.lastIndexOf(',');
    const decimal = lastDot > lastComma ? '.' : ',';
    const thousands = decimal === '.' ? ',' : '.';
    return compact.split(thousands).join('').replace(decimal, '.');
  }
  // Only one kind of separator present.
  const separator = dots > 0 ? '.' : ',';
  const count = dots > 0 ? dots : commas;
  if (count > 1) {
    // Repeated separator can only be thousands grouping: 1.234.567
    if (
      !compact
        .split(separator)
        .slice(1)
        .every((g) => g.length === 3)
    ) {
      return null;
    }
    return compact.split(separator).join('');
  }
  const [head, tail] = compact.split(separator);
  // "1,234" is a thousands group; "1,23" or "1,2345" is a decimal.
  if (separator === ',' && tail.length === 3 && head.length > 0) {
    return head + tail;
  }
  return `${head}.${tail}`;
};
