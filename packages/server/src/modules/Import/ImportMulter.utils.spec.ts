import * as XLSX from 'xlsx';
import { ServiceError } from '../Items/ServiceError';
import {
  allowSheetExtensions,
  validateImportFileMagicBytes,
} from './ImportMulter.utils';

/**
 * Browsers do not know the OFX/QFX types, so they upload those files with
 * an empty, text/plain or application/octet-stream mimetype. The upload
 * must be accepted by file name, and OFX 2.x (which starts with an XML
 * declaration) must get past the magic-bytes check.
 */
describe('import upload file filter', () => {
  const filter = (file: Record<string, string>) => {
    const cb = jest.fn();
    allowSheetExtensions({} as any, file as any, cb);
    return cb.mock.calls[0];
  };

  it('still accepts a CSV by mimetype', () => {
    expect(
      filter({ originalname: 'statement.csv', mimetype: 'text/csv' }),
    ).toEqual([null, true]);
  });

  it('accepts a .ofx file whatever mimetype the browser sends', () => {
    expect(
      filter({ originalname: 'statement.ofx', mimetype: 'text/plain' }),
    ).toEqual([null, true]);
    expect(filter({ originalname: 'Statement.OFX', mimetype: '' })).toEqual([
      null,
      true,
    ]);
    expect(
      filter({
        originalname: 'statement.ofx',
        mimetype: 'application/octet-stream',
      }),
    ).toEqual([null, true]);
  });

  it('accepts a .qfx file', () => {
    expect(
      filter({
        originalname: 'quicken.qfx',
        mimetype: 'application/x-ofx',
      }),
    ).toEqual([null, true]);
  });

  it('rejects other unknown files', () => {
    const [error] = filter({
      originalname: 'notes.txt',
      mimetype: 'text/plain',
    });

    expect(error).toBeInstanceOf(ServiceError);
    expect(error.errorType).toBe('IMPORTED_FILE_EXTENSION_INVALID');
  });
});

describe('validateImportFileMagicBytes', () => {
  it('allows an OFX 2.x XML statement', async () => {
    const xml = Buffer.from(
      '<?xml version="1.0" encoding="UTF-8"?>\n<?OFX OFXHEADER="200"?>\n<OFX><BANKMSGSRSV1></BANKMSGSRSV1></OFX>',
    );

    await expect(validateImportFileMagicBytes(xml)).resolves.toBeUndefined();
  });

  it('allows an OFX 1.x SGML statement (no magic bytes)', async () => {
    const sgml = Buffer.from('OFXHEADER:100\nDATA:OFXSGML\n\n<OFX></OFX>');

    await expect(validateImportFileMagicBytes(sgml)).resolves.toBeUndefined();
  });

  /** A compound-file (OLE2) container holding one stream, like a .doc. */
  const compoundFile = (streamName: string): Buffer => {
    const cfb = XLSX.CFB.utils.cfb_new();
    XLSX.CFB.utils.cfb_add(cfb, streamName, Buffer.from('not a workbook'));
    return Buffer.from(XLSX.CFB.write(cfb, { type: 'buffer' }) as any);
  };

  it('allows a legacy Excel 97-2003 (.xls) workbook', async () => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([
        ['Date', 'Description', 'Amount'],
        ['13/11/2026', 'Card payment', -12.5],
      ]),
      'Statement',
    );
    const xls: Buffer = XLSX.write(workbook, {
      bookType: 'biff8',
      type: 'buffer',
    });

    await expect(validateImportFileMagicBytes(xls)).resolves.toBeUndefined();
  });

  it('rejects other compound files, such as a .doc renamed to .xls', async () => {
    await expect(
      validateImportFileMagicBytes(compoundFile('WordDocument')),
    ).rejects.toThrow(ServiceError);
  });

  it('still rejects XML that is not an OFX document', async () => {
    const xml = Buffer.from(
      '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>',
    );

    await expect(validateImportFileMagicBytes(xml)).rejects.toThrow(
      ServiceError,
    );
  });
});
