import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as zlib from 'zlib';
import {
  DumpCell,
  DumpCorruptError,
  DumpTable,
  assertSameTables,
  readDump,
  verifyDump,
  writeDump,
} from './DumpFormat';

async function* rowsOf(rows: DumpCell[][]) {
  yield* rows;
}

const table = (name: string, rows: DumpCell[][]): DumpTable => ({
  name,
  createSql: `CREATE TABLE \`${name}\` (a text)`,
  columns: ['a', 'b'],
  rows: rowsOf(rows),
});

async function* tables(...list: DumpTable[]) {
  yield* list;
}

describe('the organisation dump file', () => {
  let dir: string;
  let file: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dump-format-'));
    file = path.join(dir, 'dump.gz');
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  const lines = () =>
    zlib.gunzipSync(fs.readFileSync(file)).toString('utf8').split('\n');
  const writeLines = (content: string[]) =>
    fs.writeFileSync(file, zlib.gzipSync(content.join('\n')));

  it('gives back exactly the tables and rows written', async () => {
    const tricky: DumpCell[][] = [
      ['line one\nline two\r\n', null],
      ['  and   are not line ends', ''],
      ['emoji 😀 and "quotes" and \\ and \0', '0.1000000000000000000001'],
      [{ b64: Buffer.from([0, 255, 10]).toString('base64') }, 'x'],
    ];
    await writeDump(tables(table('first', tricky), table('empty', [])), file);

    const seen: Record<string, DumpCell[][]> = {};
    for await (const event of readDump(file)) {
      if (event.kind === 'table') {
        seen[event.table.name] = [];
        expect(event.table.columns).toEqual(['a', 'b']);
      } else if (event.kind === 'row') {
        seen[event.table].push(event.cells);
      }
    }
    expect(seen).toEqual({ first: tricky, empty: [] });
  });

  it('reports each table in the summary, and reading agrees', async () => {
    const written = await writeDump(
      tables(table('a', [['1', '2']]), table('b', [])),
      file,
    );
    expect(written.tables.a.rows).toBe(1);
    expect(written.tables.b.rows).toBe(0);

    const read = await verifyDump(file);
    expect(() => assertSameTables(written, read)).not.toThrow();
  });

  it('gives the same digest whatever order the rows come in', async () => {
    const one = await writeDump(
      tables(
        table('a', [
          ['1', '2'],
          ['3', '4'],
        ]),
      ),
      file,
    );
    const other = await writeDump(
      tables(
        table('a', [
          ['3', '4'],
          ['1', '2'],
        ]),
      ),
      file,
    );
    expect(one.tables.a.digest).toBe(other.tables.a.digest);
  });

  it('notices the same row count with different content', async () => {
    const one = await writeDump(tables(table('a', [['1', '2']])), file);
    const other = await writeDump(tables(table('a', [['1', '3']])), file);

    expect(() => assertSameTables(one, other)).toThrow(DumpCorruptError);
  });

  it('notices a table missing from a summary', async () => {
    const one = await writeDump(tables(table('a', []), table('b', [])), file);
    const other = await writeDump(tables(table('a', [])), file);

    expect(() => assertSameTables(one, other)).toThrow(DumpCorruptError);
  });

  it('refuses a file cut short', async () => {
    await writeDump(tables(table('a', [['1', '2']])), file);
    const bytes = fs.readFileSync(file);
    fs.writeFileSync(file, bytes.subarray(0, bytes.length - 12));

    await expect(verifyDump(file)).rejects.toThrow();
  });

  it('refuses a well-formed gzip with no closing line', async () => {
    await writeDump(tables(table('a', [['1', '2']])), file);
    writeLines(lines().slice(0, -2));

    await expect(verifyDump(file)).rejects.toThrow(DumpCorruptError);
  });

  it('refuses a dump with a row removed', async () => {
    await writeDump(
      tables(
        table('a', [
          ['1', '2'],
          ['3', '4'],
        ]),
      ),
      file,
    );
    const content = lines();
    content.splice(2, 1);
    writeLines(content);

    await expect(verifyDump(file)).rejects.toThrow(DumpCorruptError);
  });

  it('refuses a dump with a changed value', async () => {
    await writeDump(tables(table('a', [['1', '2']])), file);
    const content = lines().map((line) =>
      line === '["1","2"]' ? '["1","9"]' : line,
    );
    writeLines(content);

    await expect(verifyDump(file)).rejects.toThrow(DumpCorruptError);
  });

  it('refuses a file that is not a dump', async () => {
    fs.writeFileSync(file, zlib.gzipSync('{"hello":"world"}\n'));

    await expect(verifyDump(file)).rejects.toThrow(DumpCorruptError);
  });

  it('refuses an empty file', async () => {
    fs.writeFileSync(file, '');

    await expect(verifyDump(file)).rejects.toThrow(DumpCorruptError);
  });
});
