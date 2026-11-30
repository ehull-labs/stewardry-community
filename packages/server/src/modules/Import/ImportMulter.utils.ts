import * as Multer from 'multer';
import * as path from 'path';
import { fromBuffer as fileTypeFromBuffer } from 'file-type';
import * as XLSX from 'xlsx';
import { ServiceError } from '../Items/ServiceError';
import { isOfxBuffer } from './parsers/ofx.utils';

export const getImportsStoragePath = () => {
  return path.join(global.__static_dirname, `/imports`);
};

export const ALLOWED_SHEET_MIMES = new Set([
  'text/csv',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

/**
 * OFX/QFX statements are accepted by file name: browsers have no registered
 * type for them and send an empty, text/plain or octet-stream mimetype.
 */
export const ALLOWED_STATEMENT_EXTENSIONS = new Set(['.ofx', '.qfx']);

const XML_MIMES = new Set(['application/xml', 'text/xml']);

/**
 * file-type reports a legacy Excel 97-2003 (.xls) file as a generic OLE2
 * compound file, the same container as .doc and .msi. It is a workbook only
 * when the container holds an Excel workbook stream ("Workbook", or "Book"
 * in Excel 5/95 files).
 */
export function isLegacyExcelBuffer(buffer: Buffer): boolean {
  try {
    const container = XLSX.CFB.read(buffer, { type: 'buffer' });
    return ['Workbook', 'Book'].some(
      (name) => !!XLSX.CFB.find(container, name),
    );
  } catch {
    return false;
  }
}

export function allowSheetExtensions(req, file, cb) {
  const extension = path.extname(file.originalname || '').toLowerCase();

  if (
    !ALLOWED_SHEET_MIMES.has(file.mimetype) &&
    !ALLOWED_STATEMENT_EXTENSIONS.has(extension)
  ) {
    cb(new ServiceError('IMPORTED_FILE_EXTENSION_INVALID'));
    return;
  }
  cb(null, true);
}

// Guards against MIME-type spoofing by inspecting actual file bytes via file-type.
// CSV and OFX 1.x files have no magic bytes so fileTypeFromBuffer returns undefined
// for them; the Multer layer already validated the file in that case, so undefined
// is allowed. OFX 2.x is detected as XML and allowed only when it is an OFX document,
// and a compound file only when it is an .xls workbook.
export async function validateImportFileMagicBytes(
  buffer: Buffer,
): Promise<void> {
  const detected = await fileTypeFromBuffer(buffer);

  // file-type returns undefined for plain text (CSV, OFX SGML) — allow through.
  if (!detected) return;

  if (XML_MIMES.has(detected.mime) && isOfxBuffer(buffer)) return;

  if (detected.mime === 'application/x-cfb' && isLegacyExcelBuffer(buffer))
    return;

  if (!ALLOWED_SHEET_MIMES.has(detected.mime)) {
    throw new ServiceError('IMPORTED_FILE_EXTENSION_INVALID');
  }
}

const storage = Multer.diskStorage({
  destination: function (req, file, cb) {
    const path = getImportsStoragePath();
    cb(null, path);
  },
  filename: function (req, file, cb) {
    // Add the creation timestamp to clean up temp files later.
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix);
  },
});

export const uploadImportFileMulterOptions = {
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: allowSheetExtensions,
};
