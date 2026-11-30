import * as crypto from 'crypto';
import * as fs from 'fs';
import * as zlib from 'zlib';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';

/**
 * The file an organisation's database is dumped to: gzipped lines of JSON.
 *
 * ```
 * {"format":"organization-dump","version":1}
 * {"table":"items","createSql":"CREATE TABLE …","columns":["ID","NAME"]}
 * ["1","Widget"]
 * ["2",null]
 * {"tables":{"items":{"rows":2,"digest":"…"}}}
 * ```
 *
 * The last line carries every table's row count and content digest, so a file
 * cut short or altered is told apart from a good one by reading it through.
 *
 * Every value is a string, so nothing passes through a JavaScript number or
 * date on its way out and back. Binary values are `{ "b64": "…" }`.
 */
export const DUMP_FORMAT = 'organization-dump';
export const DUMP_VERSION = 1;

const NEWLINE = 0x0a;

export type DumpCell = string | null | { b64: string };

export interface DumpTable {
  name: string;
  createSql: string;
  columns: string[];
  rows: AsyncIterable<DumpCell[]>;
}

export interface DumpTableSummary {
  rows: number;
  digest: string;
}

export interface DumpSummary {
  tables: Record<string, DumpTableSummary>;
}

export type DumpEvent =
  | { kind: 'table'; table: Omit<DumpTable, 'rows'> }
  | { kind: 'row'; table: string; cells: DumpCell[] }
  | { kind: 'end'; summary: DumpSummary };

/** A dump that doesn't hold what it should. Never drop anything on one. */
export class DumpCorruptError extends Error {
  constructor(message: string) {
    super(`Organisation dump is not valid: ${message}`);
    this.name = 'DumpCorruptError';
  }
}

/**
 * A running digest of a table's rows. Rows hash one at a time and combine by
 * XOR, so the digest doesn't depend on the order the database returned them
 * in. That lets a restored table be compared with its dump without either
 * side having to sort.
 */
export class RowDigest {
  private readonly combined = Buffer.alloc(32);
  public rows = 0;

  update(cells: DumpCell[]): void {
    const hash = crypto
      .createHash('sha256')
      .update(JSON.stringify(cells), 'utf8')
      .digest();

    for (let i = 0; i < hash.length; i++) {
      this.combined[i] ^= hash[i];
    }
    this.rows += 1;
  }

  summary(): DumpTableSummary {
    return { rows: this.rows, digest: this.combined.toString('hex') };
  }
}

/**
 * Writes a dump file.
 * @returns What was written, table by table.
 */
export async function writeDump(
  tables: AsyncIterable<DumpTable>,
  filePath: string,
): Promise<DumpSummary> {
  const summary: DumpSummary = { tables: {} };

  async function* lines() {
    yield line({ format: DUMP_FORMAT, version: DUMP_VERSION });

    for await (const { rows, ...table } of tables) {
      const digest = new RowDigest();
      yield line({
        table: table.name,
        createSql: table.createSql,
        columns: table.columns,
      });

      for await (const cells of rows) {
        digest.update(cells);
        yield line(cells);
      }
      summary.tables[table.name] = digest.summary();
    }
    yield line(summary);
  }
  await pipeline(
    Readable.from(lines()),
    zlib.createGzip(),
    fs.createWriteStream(filePath, { mode: 0o600 }),
  );
  return summary;
}

/**
 * Reads a dump file, checking it as it goes. Anything wrong throws
 * `DumpCorruptError`, so a consumer that reaches `end` has read a whole dump.
 * A consumer that acts on rows as they arrive should run `verifyDump` first.
 */
export async function* readDump(filePath: string): AsyncGenerator<DumpEvent> {
  const source = jsonLines(filePath);
  const first = await source.next();

  if (
    first.done ||
    first.value?.format !== DUMP_FORMAT ||
    first.value?.version !== DUMP_VERSION
  ) {
    throw new DumpCorruptError('the header is missing or unknown.');
  }
  const computed: DumpSummary = { tables: {} };
  let current: { name: string; digest: RowDigest } | null = null;

  const closeTable = () => {
    if (current) computed.tables[current.name] = current.digest.summary();
    current = null;
  };

  for await (const value of source) {
    if (Array.isArray(value)) {
      if (!current) throw new DumpCorruptError('a row has no table.');
      current.digest.update(value);
      yield { kind: 'row', table: current.name, cells: value };
    } else if (typeof value?.table === 'string') {
      closeTable();
      current = { name: value.table, digest: new RowDigest() };
      yield {
        kind: 'table',
        table: {
          name: value.table,
          createSql: value.createSql,
          columns: value.columns,
        },
      };
    } else if (value?.tables) {
      closeTable();
      assertSameTables(value, computed);
      yield { kind: 'end', summary: computed };
      return;
    } else {
      throw new DumpCorruptError('an unknown line was found.');
    }
  }
  throw new DumpCorruptError('the closing line is missing.');
}

/**
 * Reads a dump through, without acting on it.
 * @returns What the file holds.
 * @throws {DumpCorruptError}
 */
export async function verifyDump(filePath: string): Promise<DumpSummary> {
  for await (const event of readDump(filePath)) {
    if (event.kind === 'end') return event.summary;
  }
  throw new DumpCorruptError('the closing line is missing.');
}

/**
 * @throws {DumpCorruptError} Unless both name the same tables, with the same
 * row counts and content digests.
 */
export function assertSameTables(
  expected: DumpSummary,
  actual: DumpSummary,
): void {
  const names = new Set([
    ...Object.keys(expected.tables),
    ...Object.keys(actual.tables),
  ]);
  for (const name of names) {
    const want = expected.tables[name];
    const got = actual.tables[name];

    if (!want || !got) {
      throw new DumpCorruptError(`table ${name} is on one side only.`);
    }
    if (want.rows !== got.rows || want.digest !== got.digest) {
      throw new DumpCorruptError(
        `table ${name} differs (${want.rows} rows expected, ${got.rows} found).`,
      );
    }
  }
}

/** The SHA-256 of a file, in hex. */
export async function sha256File(filePath: string): Promise<string> {
  const hash = crypto.createHash('sha256');

  for await (const chunk of fs.createReadStream(filePath)) {
    hash.update(chunk);
  }
  return hash.digest('hex');
}

const line = (value: unknown) => `${JSON.stringify(value)}\n`;

/**
 * The file's lines, parsed. Splits on the newline byte itself: `readline` also
 * breaks on U+2028 and U+2029, which `JSON.stringify` leaves unescaped, and
 * would tear any row holding one.
 */
async function* jsonLines(filePath: string): AsyncGenerator<any> {
  const gunzip = zlib.createGunzip();
  const file = fs.createReadStream(filePath);

  file.on('error', (error) => gunzip.destroy(error));
  let pending: Buffer[] = [];

  try {
    for await (const chunk of file.pipe(gunzip) as AsyncIterable<Buffer>) {
      let start = 0;
      let end = chunk.indexOf(NEWLINE);

      while (end !== -1) {
        pending.push(chunk.subarray(start, end));
        yield parse(Buffer.concat(pending));
        pending = [];
        start = end + 1;
        end = chunk.indexOf(NEWLINE, start);
      }
      if (start < chunk.length) pending.push(chunk.subarray(start));
    }
  } catch (error) {
    if (error instanceof DumpCorruptError) throw error;
    throw new DumpCorruptError(
      error instanceof Error ? error.message : String(error),
    );
  }
}

const parse = (bytes: Buffer) => {
  try {
    return JSON.parse(bytes.toString('utf8'));
  } catch {
    throw new DumpCorruptError('a line is not valid JSON.');
  }
};
