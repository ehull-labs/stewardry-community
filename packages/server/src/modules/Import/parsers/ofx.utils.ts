/**
 * Minimal OFX/QFX statement reader.
 *
 * Handles both OFX 1.x (SGML, leaf tags left unclosed) and OFX 2.x (XML)
 * with a tag extractor rather than an XML parser, so no dependency is
 * needed and the SGML form, which no XML parser accepts, works too.
 */

/** Column names the parsed rows carry; they match the importable's field names. */
export const OFX_COLUMNS = [
  'Date',
  'Payee',
  'Description',
  'Reference No.',
  'Amount',
  'FITID',
  'Currency',
] as const;

export type OfxRow = Record<(typeof OFX_COLUMNS)[number], string>;

export interface ParsedOfx {
  rows: OfxRow[];
  columns: string[];
  /**
   * CURDEF of the statement, e.g. "GBP"; undefined when absent. Every row
   * carries it too, as its Currency column.
   */
  currencyCode?: string;
}

const SNIFF_BYTES = 4096;

/**
 * Whether the buffer looks like an OFX/QFX file: an `OFXHEADER:` line
 * (1.x) or an `<OFX>` root (2.x) within the first 4KB.
 */
export const isOfxBuffer = (buffer: Buffer): boolean => {
  const head = buffer.subarray(0, SNIFF_BYTES).toString('latin1');

  return /OFXHEADER\s*[:=]/i.test(head) || /<OFX>/i.test(head);
};

/**
 * Parses the STMTTRN records of an OFX/QFX statement into import rows.
 */
export const parseOfx = (buffer: Buffer): ParsedOfx => {
  const text = buffer.toString('utf8');

  const currencyCode = readTag(text, 'CURDEF') || undefined;
  const rows = (text.match(/<STMTTRN>[\s\S]*?<\/STMTTRN>/gi) || []).map(
    (block): OfxRow => ({
      Date: formatOfxDate(readTag(block, 'DTPOSTED')),
      Payee: readTag(block, 'NAME'),
      Description: readTag(block, 'MEMO'),
      'Reference No.': readTag(block, 'CHECKNUM') || readTag(block, 'REFNUM'),
      Amount: readTag(block, 'TRNAMT'),
      FITID: readTag(block, 'FITID'),
      Currency: currencyCode ?? '',
    }),
  );
  return { rows, columns: [...OFX_COLUMNS], currencyCode };
};

/**
 * Reads the first `<TAG>value` in the text. The value runs until the next
 * tag (SGML leaves leaf tags unclosed) or the closing tag (XML).
 */
const readTag = (text: string, tag: string): string => {
  const match = text.match(new RegExp(`<${tag}>([^<]*)`, 'i'));

  return match ? unescapeXml(match[1]).trim() : '';
};

const unescapeXml = (value: string): string =>
  value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

/**
 * OFX dates are `YYYYMMDD[HHMMSS[.XXX]][[gmt offset:TZ]]`; the statement
 * date is the first eight digits.
 */
const formatOfxDate = (value: string): string => {
  const match = value.match(/^(\d{4})(\d{2})(\d{2})/);

  return match ? `${match[1]}-${match[2]}-${match[3]}` : value;
};
