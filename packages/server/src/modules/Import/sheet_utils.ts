import * as XLSX from 'xlsx';
import { isUtf8 } from 'buffer';
import { first } from 'lodash';
import { isOfxBuffer, parseOfx } from './parsers/ofx.utils';

const UTF8_CODEPAGE = 65001;
const UTF8_BOM = Buffer.from([0xef, 0xbb, 0xbf]);

/**
 * Whether the buffer is UTF-8 text that SheetJS would not recognise as such:
 * it honours a byte-order mark but otherwise decodes CSV text as cp1252.
 */
const isUtf8WithoutBom = (buffer: Buffer): boolean =>
  !buffer.subarray(0, 3).equals(UTF8_BOM) && isUtf8(buffer);

/**
 * Parses the given sheet buffer to worksheet.
 *
 * SheetJS decodes a CSV without a byte-order mark as cp1252, which turns a
 * UTF-8 "£" into "Â£"; a buffer that is valid UTF-8 is read as UTF-8 instead.
 * Binary workbooks (xlsx) carry their own encoding and ignore the codepage.
 * @param {Buffer} buffer
 * @returns {XLSX.WorkSheet}
 */
export function parseFirstSheet(buffer: Buffer): XLSX.WorkSheet {
  const workbook = XLSX.read(buffer, {
    type: 'buffer',
    raw: true,
    ...(isUtf8WithoutBom(buffer) ? { codepage: UTF8_CODEPAGE } : {}),
  });

  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];

  return worksheet;
}

/**
 * Extracts the given worksheet to columns.
 * @param {XLSX.WorkSheet} worksheet
 * @returns {Array<string>}
 */
export function extractSheetColumns(worksheet: XLSX.WorkSheet): Array<string> {
  // By default, sheet_to_json scans the first row and uses the values as headers.
  // With the header: 1 option, the function exports an array of arrays of values.
  const sheetCells = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
  const sheetCols = first(sheetCells) as Array<string>;

  return sheetCols.filter((col) => col);
}

/**
 * Parses the given worksheet to json values. the keys are columns labels.
 * @param {XLSX.WorkSheet} worksheet
 * @returns {Array<Record<string, string>>}
 */
export function parseSheetToJson(
  worksheet: XLSX.WorkSheet,
): Array<Record<string, string>> {
  return XLSX.utils.sheet_to_json(worksheet, {});
}

/**
 * Parses the given sheet buffer then retrieves the sheet data and columns.
 * @param {Buffer} buffer
 */
export function parseSheetData(
  buffer: Buffer,
): [Array<Record<string, string>>, string[]] {
  const worksheet = parseFirstSheet(buffer);

  const columns = extractSheetColumns(worksheet);
  const data = parseSheetToJson(worksheet);

  return [data, columns];
}

/**
 * Parses an uploaded import file to rows and columns, whatever its format:
 * OFX/QFX statements go through the OFX reader, everything else through
 * SheetJS. The stored file has no extension, so the content is sniffed.
 * @param {Buffer} buffer
 */
export function parseImportFile(
  buffer: Buffer,
): [Array<Record<string, string>>, string[]] {
  if (isOfxBuffer(buffer)) {
    const { rows, columns } = parseOfx(buffer);
    return [rows, columns];
  }
  return parseSheetData(buffer);
}
