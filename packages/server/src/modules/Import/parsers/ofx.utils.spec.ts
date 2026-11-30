import { isOfxBuffer, parseOfx } from './ofx.utils';

/** OFX 1.x SGML as UK banks (Barclays, HSBC, Lloyds) export: leaf tags unclosed. */
const OFX_SGML = `OFXHEADER:100
DATA:OFXSGML
VERSION:102
SECURITY:NONE
ENCODING:USASCII
CHARSET:1252
COMPRESSION:NONE
OLDFILEUID:NONE
NEWFILEUID:NONE

<OFX>
<SIGNONMSGSRSV1>
<SONRS>
<STATUS><CODE>0<SEVERITY>INFO</STATUS>
<DTSERVER>20240328120000
<LANGUAGE>ENG
</SONRS>
</SIGNONMSGSRSV1>
<BANKMSGSRSV1>
<STMTTRNRS>
<TRNUID>1
<STATUS><CODE>0<SEVERITY>INFO</STATUS>
<STMTRS>
<CURDEF>GBP
<BANKACCTFROM><BANKID>201234<ACCTID>12345678<ACCTTYPE>CHECKING</BANKACCTFROM>
<BANKTRANLIST>
<DTSTART>20240301
<DTEND>20240328
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20240326000000
<TRNAMT>-45.00
<FITID>2024032600001
<NAME>TESCO STORES 2041
<MEMO>CARD PAYMENT TO TESCO STORES 2041
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20240327
<TRNAMT>1200.00
<FITID>2024032700002
<CHECKNUM>000123
<NAME>ACME LTD
</STMTTRN>
</BANKTRANLIST>
<LEDGERBAL><BALAMT>1155.00<DTASOF>20240328</LEDGERBAL>
</STMTRS>
</STMTTRNRS>
</BANKMSGSRSV1>
</OFX>
`;

/** OFX 2.x XML: proper closing tags and an XML declaration. */
const OFX_XML = `<?xml version="1.0" encoding="UTF-8"?>
<?OFX OFXHEADER="200" VERSION="211" SECURITY="NONE" OLDFILEUID="NONE" NEWFILEUID="NONE"?>
<OFX>
  <BANKMSGSRSV1>
    <STMTTRNRS>
      <STMTRS>
        <CURDEF>GBP</CURDEF>
        <BANKTRANLIST>
          <STMTTRN>
            <TRNTYPE>POS</TRNTYPE>
            <DTPOSTED>20240105120000.000[+0:GMT]</DTPOSTED>
            <TRNAMT>-12.50</TRNAMT>
            <FITID>FIT-0001</FITID>
            <REFNUM>REF789</REFNUM>
            <NAME>Coffee &amp; Co</NAME>
            <MEMO>Contactless</MEMO>
          </STMTTRN>
        </BANKTRANLIST>
      </STMTRS>
    </STMTTRNRS>
  </BANKMSGSRSV1>
</OFX>
`;

describe('isOfxBuffer', () => {
  it('recognises an OFX 1.x SGML file by its OFXHEADER', () => {
    expect(isOfxBuffer(Buffer.from(OFX_SGML))).toBe(true);
  });

  it('recognises an OFX 2.x XML file by its <OFX> root', () => {
    expect(isOfxBuffer(Buffer.from(OFX_XML))).toBe(true);
  });

  it('rejects a CSV statement', () => {
    expect(
      isOfxBuffer(
        Buffer.from('Date,Description,Amount\n26/03/2024,Tesco,-45.00\n'),
      ),
    ).toBe(false);
  });

  it('only looks at the start of the file', () => {
    const padded = 'x'.repeat(5000) + '<OFX>';
    expect(isOfxBuffer(Buffer.from(padded))).toBe(false);
  });
});

describe('parseOfx', () => {
  it('reads every STMTTRN of an OFX 1.x SGML statement with unclosed tags', () => {
    const { rows, columns, currencyCode } = parseOfx(Buffer.from(OFX_SGML));

    expect(currencyCode).toBe('GBP');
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
        Payee: 'TESCO STORES 2041',
        Description: 'CARD PAYMENT TO TESCO STORES 2041',
        'Reference No.': '',
        Amount: '-45.00',
        FITID: '2024032600001',
        Currency: 'GBP',
      },
      {
        Date: '2024-03-27',
        Payee: 'ACME LTD',
        Description: '',
        'Reference No.': '000123',
        Amount: '1200.00',
        FITID: '2024032700002',
        Currency: 'GBP',
      },
    ]);
  });

  it('reads an OFX 2.x XML statement, unescaping entities and dropping the timezone', () => {
    const { rows, currencyCode } = parseOfx(Buffer.from(OFX_XML));

    expect(currencyCode).toBe('GBP');
    expect(rows).toEqual([
      {
        Date: '2024-01-05',
        Payee: 'Coffee & Co',
        Description: 'Contactless',
        'Reference No.': 'REF789',
        Amount: '-12.50',
        FITID: 'FIT-0001',
        Currency: 'GBP',
      },
    ]);
  });

  it('leaves Currency empty when the statement has no CURDEF', () => {
    const noCurdef = `OFXHEADER:100\n\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20240326<TRNAMT>-45.00<FITID>F1</STMTTRN></BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

    expect(parseOfx(Buffer.from(noCurdef)).rows[0].Currency).toBe('');
  });

  it('returns no rows for a statement without transactions', () => {
    const empty = `OFXHEADER:100\n\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>GBP<BANKTRANLIST></BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

    expect(parseOfx(Buffer.from(empty)).rows).toEqual([]);
  });
});
