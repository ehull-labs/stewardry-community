import * as XLSX from 'xlsx';
import { parseImportFile, parseSheetData } from './sheet_utils';

describe('parseSheetData', () => {
  const csv = (text: string) => Buffer.from(text, 'utf8');

  it('reads a UTF-8 CSV without a byte-order mark as UTF-8', () => {
    const [rows, columns] = parseSheetData(
      csv('Date,Paid out\n05/04/2026,"£1,200.00"\n'),
    );

    expect(columns).toEqual(['Date', 'Paid out']);
    expect(rows).toEqual([{ Date: '05/04/2026', 'Paid out': '£1,200.00' }]);
  });

  it('reads a UTF-8 CSV with a byte-order mark', () => {
    const [rows] = parseSheetData(csv('﻿Date,Amount\n05/04/2026,€12.50\n'));

    expect(rows).toEqual([{ Date: '05/04/2026', Amount: '€12.50' }]);
  });

  it('still reads a cp1252 CSV', () => {
    // 0xA3 is "£" in cp1252 and not valid UTF-8 on its own.
    const buffer = Buffer.concat([
      Buffer.from('Date,Amount\n05/04/2026,', 'utf8'),
      Buffer.from([0xa3]),
      Buffer.from('12.50\n', 'utf8'),
    ]);
    const [rows] = parseSheetData(buffer);

    expect(rows).toEqual([{ Date: '05/04/2026', Amount: '£12.50' }]);
  });

  it('keeps cell values as strings', () => {
    const [rows] = parseSheetData(csv('Date,Amount\n2026-04-05,1250.00\n'));

    expect(rows).toEqual([{ Date: '2026-04-05', Amount: '1250.00' }]);
  });
});

describe('parseImportFile', () => {
  it('parses a CSV through the sheet reader', () => {
    const csv = Buffer.from('Date,Amount\n26/03/2024,-45.00\n');

    const [rows, columns] = parseImportFile(csv);

    expect(columns).toEqual(['Date', 'Amount']);
    expect(rows).toEqual([{ Date: '26/03/2024', Amount: '-45.00' }]);
  });

  it('parses a legacy Excel 97-2003 (.xls) workbook like an .xlsx', () => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([
        ['Date', 'Amount'],
        ['26/03/2024', '-45.00'],
      ]),
      'Statement',
    );
    const xls: Buffer = XLSX.write(workbook, {
      bookType: 'biff8',
      type: 'buffer',
    });

    const [rows, columns] = parseImportFile(xls);

    expect(columns).toEqual(['Date', 'Amount']);
    expect(rows).toEqual([{ Date: '26/03/2024', Amount: '-45.00' }]);
  });

  it('parses an OFX statement into transaction rows', () => {
    const ofx = Buffer.from(
      'OFXHEADER:100\n\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>GBP' +
        '<BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20240326<TRNAMT>-45.00' +
        '<FITID>F1<NAME>TESCO</STMTTRN></BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>',
    );

    const [rows, columns] = parseImportFile(ofx);

    expect(columns).toEqual([
      'Date',
      'Payee',
      'Description',
      'Reference No.',
      'Amount',
      'FITID',
      'Currency',
    ]);
    expect(rows).toEqual([
      {
        Date: '2024-03-26',
        Payee: 'TESCO',
        Description: '',
        'Reference No.': '',
        Amount: '-45.00',
        FITID: 'F1',
        Currency: 'GBP',
      },
    ]);
  });
});
