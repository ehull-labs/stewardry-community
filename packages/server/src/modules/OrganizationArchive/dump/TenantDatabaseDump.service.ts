import { knex, Knex } from 'knex';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DumpCell,
  DumpSummary,
  DumpTable,
  RowDigest,
  assertSameTables,
  readDump,
  writeDump,
} from './DumpFormat';

/** How long to wait for running writes before giving up on freezing. */
const LOCK_WAIT_SECONDS = 30;
/** Rows are loaded in batches no larger than either of these. */
const LOAD_BATCH_ROWS = 500;
const LOAD_BATCH_BYTES = 1024 * 1024;

const GENERATED_COLUMN = /\b(VIRTUAL|STORED|PERSISTENT) GENERATED\b/i;
const UNSUPPORTED_COLUMN_TYPE =
  /^(geometry|point|linestring|polygon|multipoint|multilinestring|multipolygon|geometrycollection)$/i;

/** The driver's type names for values that may hold raw bytes. */
const BYTES_FIELD_TYPES = new Set([
  'BIT',
  'TINY_BLOB',
  'MEDIUM_BLOB',
  'LONG_BLOB',
  'BLOB',
  'VAR_STRING',
  'STRING',
  'VARCHAR',
]);
const BINARY_CHARSET = 63;

/**
 * Every value comes back as the server printed it, or as bytes for binary
 * columns. No numbers or dates are built, so nothing can round or shift.
 */
const rawTypeCast = (field: any) => {
  if (
    BYTES_FIELD_TYPES.has(field.type) &&
    (field.type === 'BIT' || field.packet?.charsetNr === BINARY_CHARSET)
  ) {
    return field.buffer();
  }
  return field.string();
};

const quoteIdentifier = (name: string) => `\`${name.replace(/`/g, '``')}\``;

const toCell = (value: unknown): DumpCell => {
  if (value === null || value === undefined) return null;
  if (Buffer.isBuffer(value)) return { b64: value.toString('base64') };
  return String(value);
};

const fromCell = (cell: DumpCell) =>
  cell !== null && typeof cell === 'object'
    ? Buffer.from(cell.b64, 'base64')
    : cell;

const cellSize = (cell: DumpCell) =>
  cell === null ? 4 : typeof cell === 'string' ? cell.length : cell.b64.length;

interface TableInfo {
  name: string;
  columns: string[];
}

/** The tenant database, held still. */
export interface FrozenDatabase {
  /** Dumps every table to a file, and says what went in. */
  dumpTo(filePath: string): Promise<DumpSummary>;
  /**
   * Drops every table, still holding them. Anyone queued on the lock then finds
   * no table, instead of writing to a database that is about to go.
   */
  dropTables(): Promise<void>;
}

/**
 * Moves a tenant database to and from a dump file.
 *
 * Works on its own connection rather than the tenant's shared one: that one
 * converts names to camelCase and values to dates and numbers, which is right
 * for the application and wrong for a byte-for-byte copy.
 */
@Injectable()
export class TenantDatabaseDumpService {
  constructor(private readonly configService: ConfigService) {}

  /**
   * Runs `work` with the database's tables locked against everyone else.
   * Writes already running finish first; anything new waits until `work`
   * returns. The lock is a write lock because only its holder can drop a table
   * without letting go: a read lock would have to be released first, and
   * whoever was queued on it would commit in the gap.
   *
   * Refuses, before locking, a database holding anything a dump can't carry,
   * and an empty one: an empty database here means the wrong database.
   */
  public async withFrozenDatabase<T>(
    databaseName: string,
    work: (database: FrozenDatabase) => Promise<T>,
  ): Promise<T> {
    return this.withSession(databaseName, async (session) => {
      const tables = await this.describeTables(session, databaseName);
      const list = tables
        .map(({ name }) => `${quoteIdentifier(name)} WRITE`)
        .join(', ');

      await session.run(`SET SESSION lock_wait_timeout = ${LOCK_WAIT_SECONDS}`);
      await session.run(`LOCK TABLES ${list}`);
      try {
        return await work({
          dumpTo: (filePath) =>
            writeDump(this.dumpTables(session, tables), filePath),
          dropTables: async () => {
            await session.run('SET SESSION FOREIGN_KEY_CHECKS = 0');
            await session.run(
              `DROP TABLE ${tables.map(({ name }) => quoteIdentifier(name)).join(', ')}`,
            );
          },
        });
      } finally {
        await session.run('UNLOCK TABLES');
      }
    });
  }

  /**
   * Loads a dump into an empty database, then reads every table back and
   * compares it with what the dump holds.
   * @throws {DumpCorruptError} If what landed differs from the dump.
   */
  public async load(
    databaseName: string,
    filePath: string,
    expected: DumpSummary,
  ): Promise<void> {
    await this.withSession(databaseName, async (session) => {
      await session.run('SET SESSION FOREIGN_KEY_CHECKS = 0');
      await session.run('SET SESSION UNIQUE_CHECKS = 0');
      // Zero dates and zero ids are data here. Strict stays on, so that a
      // value that doesn't fit is an error rather than a silent truncation.
      await session.run(
        `SET SESSION sql_mode = 'NO_AUTO_VALUE_ON_ZERO,STRICT_ALL_TABLES'`,
      );
      const tables: TableInfo[] = [];
      let batch = new InsertBatch(session);

      for await (const event of readDump(filePath)) {
        if (event.kind === 'table') {
          await batch.flush();
          await session.run(event.table.createSql);
          tables.push(event.table);
          batch = new InsertBatch(session, event.table);
        } else if (event.kind === 'row') {
          await batch.add(event.cells);
        }
      }
      await batch.flush();
      assertSameTables(expected, await this.summarize(session, tables));
    });
  }

  private async *dumpTables(
    session: DumpSession,
    tables: TableInfo[],
  ): AsyncGenerator<DumpTable> {
    for (const table of tables) {
      const [created] = await session.query(
        `SHOW CREATE TABLE ${quoteIdentifier(table.name)}`,
      );
      yield {
        ...table,
        createSql: created['Create Table'],
        rows: this.tableRows(session, table),
      };
    }
  }

  private async *tableRows(
    session: DumpSession,
    { name, columns }: TableInfo,
  ): AsyncGenerator<DumpCell[]> {
    const list = columns.map(quoteIdentifier).join(', ');
    const rows = session.stream(`SELECT ${list} FROM ${quoteIdentifier(name)}`);
    for await (const row of rows) {
      yield columns.map((column) => toCell(row[column]));
    }
  }

  private async summarize(
    session: DumpSession,
    tables: TableInfo[],
  ): Promise<DumpSummary> {
    const summary: DumpSummary = { tables: {} };

    for (const table of tables) {
      const digest = new RowDigest();

      for await (const cells of this.tableRows(session, table)) {
        digest.update(cells);
      }
      summary.tables[table.name] = digest.summary();
    }
    return summary;
  }

  /**
   * The database's tables and the columns to copy. Generated columns are left
   * out: the server computes them again. Anything else a dump would lose
   * refuses here, while refusing costs nothing.
   */
  private async describeTables(
    session: DumpSession,
    databaseName: string,
  ): Promise<TableInfo[]> {
    const tables = await session.query(
      `SELECT TABLE_NAME AS name, TABLE_TYPE AS type
         FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?`,
      [databaseName],
    );
    const unsupported = tables.filter(({ type }) => type !== 'BASE TABLE');

    if (tables.length === 0) {
      throw new Error(`Database ${databaseName} has no tables to dump.`);
    }
    if (unsupported.length > 0) {
      throw new Error(
        `Database ${databaseName} holds objects a dump can't carry: ${unsupported
          .map(({ name, type }) => `${name} (${type})`)
          .join(', ')}.`,
      );
    }
    const [{ total }] = await session.query(
      `SELECT
         (SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = ?) +
         (SELECT COUNT(*) FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = ?) +
         (SELECT COUNT(*) FROM information_schema.EVENTS WHERE EVENT_SCHEMA = ?)
         AS total`,
      [databaseName, databaseName, databaseName],
    );
    if (Number(total) > 0) {
      throw new Error(
        `Database ${databaseName} holds triggers, routines or events, which a dump can't carry.`,
      );
    }
    const columns = await session.query(
      `SELECT TABLE_NAME AS tableName, COLUMN_NAME AS name,
              DATA_TYPE AS dataType, EXTRA AS extra
         FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ?
         ORDER BY TABLE_NAME, ORDINAL_POSITION`,
      [databaseName],
    );
    const odd = columns.find(({ dataType }) =>
      UNSUPPORTED_COLUMN_TYPE.test(dataType),
    );
    if (odd) {
      throw new Error(
        `Column ${odd.tableName}.${odd.name} is a ${odd.dataType}, which a dump can't carry.`,
      );
    }
    return tables.map(({ name }) => ({
      name,
      columns: columns
        .filter(
          (column) =>
            column.tableName === name && !GENERATED_COLUMN.test(column.extra),
        )
        .map((column) => column.name),
    }));
  }

  /**
   * Runs `work` on one connection to the database, opened for this purpose
   * and closed after it.
   */
  private async withSession<T>(
    databaseName: string,
    work: (session: DumpSession) => Promise<T>,
  ): Promise<T> {
    const instance = knex({
      client: this.configService.get('tenantDatabase.client'),
      connection: {
        host: this.configService.get('tenantDatabase.host'),
        port: this.configService.get('tenantDatabase.port'),
        user: this.configService.get('tenantDatabase.user'),
        password: this.configService.get('tenantDatabase.password'),
        database: databaseName,
        // Not the application's `utf8`, which is three bytes in MySQL and
        // would mangle a four-byte character on its way out.
        charset: 'utf8mb4',
        typeCast: rawTypeCast,
      } as Knex.MySqlConnectionConfig,
      pool: { min: 0, max: 1 },
    });
    const connection = await instance.client.acquireConnection();

    try {
      const session = new DumpSession(instance, connection);

      // Fixed settings, so what is written doesn't depend on the server's
      // defaults: timestamps in UTC, identifiers in backticks.
      await session.run(`SET SESSION time_zone = '+00:00'`);
      await session.run(`SET SESSION sql_mode = ''`);
      await session.run('SET SESSION sql_quote_show_create = 1');
      return await work(session);
    } finally {
      await instance.client.releaseConnection(connection);
      await instance.destroy();
    }
  }
}

/** One connection, so that locks and session settings stay in force. */
class DumpSession {
  constructor(
    private readonly instance: Knex,
    private readonly connection: unknown,
  ) {}

  async run(sql: string, bindings: unknown[] = []): Promise<void> {
    await this.instance.raw(sql, bindings as any).connection(this.connection);
  }

  async query(sql: string, bindings: unknown[] = []): Promise<any[]> {
    const [rows] = await this.instance
      .raw(sql, bindings as any)
      .connection(this.connection);
    return rows;
  }

  stream(sql: string): AsyncIterable<any> {
    return this.instance
      .raw(sql)
      .connection(this.connection)
      .stream() as unknown as AsyncIterable<any>;
  }
}

/** Collects a table's rows into multi-row inserts. */
class InsertBatch {
  private rows: DumpCell[][] = [];
  private bytes = 0;

  constructor(
    private readonly session: DumpSession,
    private readonly table?: TableInfo,
  ) {}

  async add(cells: DumpCell[]): Promise<void> {
    this.rows.push(cells);
    this.bytes += cells.reduce((total, cell) => total + cellSize(cell), 0);

    if (this.rows.length >= LOAD_BATCH_ROWS || this.bytes >= LOAD_BATCH_BYTES) {
      await this.flush();
    }
  }

  async flush(): Promise<void> {
    if (this.rows.length === 0) return;

    const { name, columns } = this.table;
    const row = `(${columns.map(() => '?').join(', ')})`;
    const sql =
      `INSERT INTO ${quoteIdentifier(name)} ` +
      `(${columns.map(quoteIdentifier).join(', ')}) ` +
      `VALUES ${this.rows.map(() => row).join(', ')}`;

    await this.session.run(sql, this.rows.flat().map(fromCell));
    this.rows = [];
    this.bytes = 0;
  }
}
