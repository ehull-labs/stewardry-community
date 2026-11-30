import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ClsService } from 'nestjs-cls';
import { Knex } from 'knex';
import { events } from '@/common/events/events';
import { ServiceError } from '@/modules/Items/ServiceError';
import { PlanEntitlementsService } from '@/modules/PlanEntitlements/PlanEntitlements.service';
import { SystemKnexConnection } from '@/modules/System/SystemDB/SystemDB.constants';
import { TenantModel } from '@/modules/System/models/TenantModel';
import { evictTenantConnection } from '@/modules/Tenancy/TenancyDB/TenancyDB.module';
import { TENANCY_DB_CONNECTION } from '@/modules/Tenancy/TenancyDB/TenancyDB.constants';
import { TenantDBManager } from '@/modules/TenantDBManager/TenantDBManager';
import {
  DumpSummary,
  assertSameTables,
  sha256File,
  verifyDump,
} from './dump/DumpFormat';
import { TenantDatabaseDumpService } from './dump/TenantDatabaseDump.service';
import {
  ORGANIZATION_ARCHIVE_ERRORS,
  ORGANIZATION_ARCHIVE_STORE,
} from './OrganizationArchive.constants';
import {
  IOrganizationArchiveEventPayload,
  OrganizationArchiveResult,
} from './OrganizationArchive.types';
import { OrganizationArchiveStore } from './store/OrganizationArchiveStore';

/** How long a sign-in waits for an archive or restore already running. */
const SIGNIN_LOCK_WAIT_SECONDS = 120;
const LOCK_RETRY_MS = 1000;

const describe = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/**
 * Archives an organisation: dumps its database to storage, proves the stored
 * copy is good, drops the database, and restores it all when asked. The core
 * never decides when to do this.
 *
 * The rule everything here follows: **the database is dropped only after the
 * dump has been read back from storage and matched against the live tables,
 * with the tables held from before the dump began until they are gone.** The
 * tables are dropped under the same lock that froze them, and the empty
 * database after it, so a write queued on the lock is refused rather than
 * committed where no dump will find it. Up to that point any failure puts the
 * organisation back as it was. After it, the dump is the organisation, and it
 * is only removed once a restore has been read back and matched in turn.
 *
 * `archivedAt` is set before the drop, not after, so a crash between the two
 * leaves an archived organisation with a leftover database, which a restore
 * replaces from the verified dump. The other order would leave a "live"
 * organisation with no database.
 *
 * Archives and restores of one organisation exclude each other through a
 * database lock on the system connection, which the server releases by itself
 * if this process dies.
 */
@Injectable()
export class OrganizationArchiveService {
  private readonly logger = new Logger(OrganizationArchiveService.name);

  constructor(
    private readonly tenantDBManager: TenantDBManager,
    private readonly dumpService: TenantDatabaseDumpService,
    private readonly planEntitlements: PlanEntitlementsService,
    private readonly eventEmitter: EventEmitter2,
    private readonly cls: ClsService,

    @Inject(TenantModel.name)
    private readonly tenantModel: typeof TenantModel,

    @Inject(SystemKnexConnection)
    private readonly systemKnex: Knex,

    @Inject(ORGANIZATION_ARCHIVE_STORE)
    private readonly store: OrganizationArchiveStore,
  ) {}

  /**
   * Archives the organisation. Archiving one that is already archived does
   * nothing and says so.
   * @throws {ServiceError} With the organisation as it was, unless the message
   * says otherwise.
   */
  public async archive(
    organizationId: string,
  ): Promise<OrganizationArchiveResult> {
    const { id } = await this.findTenant(organizationId);

    return this.withOrganizationLock(id, organizationId, 0, async (lock) => {
      const tenant = await this.tenantModel.query().findById(id);

      if (tenant.archivedAt) {
        return {
          status: 'already_archived',
          message: `Organisation ${organizationId} is already archived. Nothing was done.`,
        };
      }
      this.assertCanArchive(tenant);

      if (!(await this.tenantDBManager.databaseExists())) {
        throw this.archiveFailed(
          organizationId,
          `The database of ${organizationId} was not found.`,
        );
      }
      await this.tenantModel
        .query()
        .findById(id)
        .patch({ archivingAt: new Date() } as any);

      const key = this.newDumpKey(organizationId);
      let dropFailure: unknown;
      try {
        dropFailure = await this.dumpAndVerify(tenant, key, lock);
      } catch (error) {
        await this.abandonArchive(id, key);
        this.logger.error(
          `Archiving ${organizationId} failed, nothing was dropped: ${describe(error)}`,
        );
        throw this.archiveFailed(
          organizationId,
          `Organisation ${organizationId} could not be archived and was left as it was.`,
        );
      }
      evictTenantConnection(organizationId);

      try {
        if (dropFailure) throw dropFailure;
        await this.tenantDBManager.dropDatabase();
      } catch (error) {
        this.logger.error(
          `Dropping the database of ${organizationId} failed: ${describe(error)}`,
        );
        throw this.archiveFailed(
          organizationId,
          `Organisation ${organizationId} is archived and its dump is safe, but its database could not be dropped.`,
        );
      }
      await this.afterChange(tenant, events.organization.archived);

      return {
        status: 'archived',
        message: `Organisation ${organizationId} was archived.`,
      };
    });
  }

  /**
   * Restores the organisation. Restoring one that isn't archived does nothing
   * and says so, after clearing any mark a crashed archive left behind.
   * @param {number} lockWaitSeconds - How long to wait for a running archive.
   * @throws {ServiceError} With the organisation still archived and its dump
   * in place.
   */
  public async restore(
    organizationId: string,
    lockWaitSeconds = 0,
  ): Promise<OrganizationArchiveResult> {
    const { id } = await this.findTenant(organizationId);

    return this.withOrganizationLock(
      id,
      organizationId,
      lockWaitSeconds,
      async () => {
        const tenant = await this.tenantModel.query().findById(id);

        if (!tenant.archivedAt) {
          if (tenant.archivingAt) {
            await this.tenantModel
              .query()
              .findById(id)
              .patch({ archivingAt: null } as any);
          }
          return {
            status: 'not_archived',
            message: `Organisation ${organizationId} is not archived. Nothing was done.`,
          };
        }
        try {
          await this.loadDump(tenant);
        } catch (error) {
          this.logger.error(
            `Restoring ${organizationId} failed: ${describe(error)}`,
          );
          throw new ServiceError(
            ORGANIZATION_ARCHIVE_ERRORS.ORGANIZATION_RESTORE_FAILED,
            `Organisation ${organizationId} could not be restored just now. Nothing was lost; please try again shortly.`,
            null,
            HttpStatus.SERVICE_UNAVAILABLE,
          );
        }
        await this.tenantModel
          .query()
          .findById(id)
          .patch({
            archivedAt: null,
            archivingAt: null,
            archiveKey: null,
            archiveChecksum: null,
          } as any);

        await this.removeDump(organizationId, tenant.archiveKey);
        await this.afterChange(tenant, events.organization.restored);

        return {
          status: 'restored',
          message: `Organisation ${organizationId} was restored.`,
        };
      },
    );
  }

  /**
   * Makes sure the organisation's database is there, restoring it if not.
   * For the moment someone arrives at an organisation: the usual case is one
   * read of the tenant row.
   */
  public async ensureAvailable(organizationId: string): Promise<void> {
    const tenant = await this.findTenant(organizationId);

    if (tenant.archivedAt || tenant.archivingAt) {
      await this.restore(organizationId, SIGNIN_LOCK_WAIT_SECONDS);
    }
  }

  /** Removes the dump of an organisation that is being deleted for good. */
  public async discardDump(tenant: TenantModel): Promise<void> {
    if (tenant.archiveKey) {
      await this.removeDump(tenant.organizationId, tenant.archiveKey);
    }
  }

  private assertCanArchive(tenant: TenantModel): void {
    if (!tenant.initializedAt || !tenant.seededAt) {
      throw new ServiceError(
        ORGANIZATION_ARCHIVE_ERRORS.ORGANIZATION_NOT_BUILT,
        `Organisation ${tenant.organizationId} has not been built, so there is nothing to archive.`,
        null,
        HttpStatus.CONFLICT,
      );
    }
    if (tenant.isBuildRunning || tenant.isUpgradeRunning) {
      throw this.busy(tenant.organizationId);
    }
  }

  /**
   * Dumps the frozen database, stores the dump, reads it back, compares it
   * with what was dumped, and only then marks the organisation archived and
   * drops its tables, without ever letting go of them.
   * @returns What stopped the tables being dropped, if anything: by then the
   * organisation is archived, so it isn't a failure to archive.
   */
  private async dumpAndVerify(
    tenant: TenantModel,
    key: string,
    lock: OrganizationLock,
  ): Promise<unknown> {
    return this.withWorkspace(async (workspace) => {
      const local = path.join(workspace, 'dump.gz');
      const fetched = path.join(workspace, 'stored.gz');

      return this.dumpService.withFrozenDatabase(
        this.tenantDBManager.getDatabaseName(tenant),
        async (database) => {
          const dumped = await database.dumpTo(local);
          const checksum = await sha256File(local);

          await this.store.put(key, local);
          await this.fetchVerified(key, checksum, fetched, dumped);
          await lock.assertHeld();

          await this.tenantModel
            .query()
            .findById(tenant.id)
            .patch({
              archivedAt: new Date(),
              archivingAt: null,
              archiveKey: key,
              archiveChecksum: checksum,
            } as any);

          return database.dropTables().catch((error) => error ?? 'failed');
        },
      );
    });
  }

  /**
   * Fetches a stored dump to a local file and checks it: the bytes, then every
   * table inside.
   * @param {DumpSummary} expected - What it must hold, when that is known.
   * @returns What the dump holds.
   */
  private async fetchVerified(
    key: string,
    checksum: string,
    filePath: string,
    expected?: DumpSummary,
  ): Promise<DumpSummary> {
    await this.store.download(key, filePath);

    if ((await sha256File(filePath)) !== checksum) {
      throw new Error(`The stored dump ${key} does not match its checksum.`);
    }
    const summary = await verifyDump(filePath);

    if (expected) assertSameTables(expected, summary);
    return summary;
  }

  /**
   * Puts the database back from the dump. The dump is checked in full before
   * anything happens, including replacing a database a crash left behind.
   * Whatever goes wrong after that, no half-made database is left.
   */
  private async loadDump(tenant: TenantModel): Promise<void> {
    await this.withWorkspace(async (workspace) => {
      const local = path.join(workspace, 'dump.gz');
      const summary = await this.fetchVerified(
        tenant.archiveKey,
        tenant.archiveChecksum,
        local,
      );
      evictTenantConnection(tenant.organizationId);
      await this.tenantDBManager.dropDatabaseIfExists();

      try {
        await this.tenantDBManager.createDatabase();
        await this.dumpService.load(
          this.tenantDBManager.getDatabaseName(tenant),
          local,
          summary,
        );
        // The dump may be from an older version of the application.
        await this.tenantDBManager.migrate();
      } catch (error) {
        evictTenantConnection(tenant.organizationId);
        await this.tenantDBManager.dropDatabaseIfExists();
        throw error;
      }
    });
  }

  /** Puts a failed archive back. Keeps a dump that was recorded as the truth. */
  private async abandonArchive(tenantId: number, key: string): Promise<void> {
    try {
      const tenant = await this.tenantModel.query().findById(tenantId);

      // The mark can land even though the call reporting it failed.
      if (tenant.archiveKey === key) return;

      await this.tenantModel
        .query()
        .findById(tenantId)
        .patch({ archivingAt: null } as any);
      await this.store.delete(key);
    } catch (error) {
      this.logger.warn(`Clearing up failed archive ${key}: ${describe(error)}`);
    }
  }

  /** A dump no longer needed. Failing to remove it harms nothing. */
  private async removeDump(organizationId: string, key: string): Promise<void> {
    try {
      await this.store.delete(key);
    } catch (error) {
      this.logger.warn(
        `The dump of ${organizationId} was not removed (${key}): ${describe(error)}`,
      );
    }
  }

  /** Follow-up that must not undo a change already made. */
  private async afterChange(tenant: TenantModel, event: string): Promise<void> {
    this.planEntitlements.forget(tenant.id);
    try {
      await this.eventEmitter.emitAsync(event, {
        tenantId: tenant.id,
        organizationId: tenant.organizationId,
      } as IOrganizationArchiveEventPayload);
    } catch (error) {
      this.logger.warn(
        `Handling ${event} for ${tenant.organizationId} failed: ${describe(error)}`,
      );
    }
  }

  private async findTenant(organizationId: string): Promise<TenantModel> {
    const tenant = await this.tenantModel.query().findOne({ organizationId });

    if (!tenant) {
      throw new ServiceError(
        'TENANT.NOT.FOUND',
        `Organisation ${organizationId} was not found.`,
        null,
        HttpStatus.NOT_FOUND,
      );
    }
    return tenant;
  }

  private newDumpKey(organizationId: string): string {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');

    return `organization-archives/${organizationId}/${stamp}-${randomUUID()}.json.gz`;
  }

  private async withWorkspace<T>(
    work: (directory: string) => Promise<T>,
  ): Promise<T> {
    const directory = await fs.mkdtemp(
      path.join(os.tmpdir(), 'organization-archive-'),
    );
    try {
      return await work(directory);
    } finally {
      await fs.rm(directory, { recursive: true, force: true });
    }
  }

  /**
   * Runs `work` as the organisation, holding its lock. Runs in a context of
   * its own, as the caller may have none (a command) or another organisation's
   * (a sign-in has none yet).
   */
  private withOrganizationLock<T>(
    tenantId: number,
    organizationId: string,
    waitSeconds: number,
    work: (lock: OrganizationLock) => Promise<T>,
  ): Promise<T> {
    return this.cls.run({ ifNested: 'override' }, async () => {
      this.cls.set('organizationId', organizationId);
      await this.cls.resolveProxyProviders([TENANCY_DB_CONNECTION]);

      const name = `organization_archive_${tenantId}`;
      const held = await this.acquireLock(name, organizationId, waitSeconds);
      const client = (this.systemKnex as any).client;

      try {
        return await work({
          assertHeld: async () => {
            const owned = await held.scalar(
              'SELECT IS_USED_LOCK(?) = CONNECTION_ID() AS HELD',
              [name],
            );
            if (owned !== 1) {
              throw new Error(`Lost the lock on ${organizationId}.`);
            }
          },
        });
      } finally {
        try {
          await held.scalar('SELECT RELEASE_LOCK(?) AS RELEASED', [name]);
        } finally {
          await client.releaseConnection(held.connection);
        }
      }
    });
  }

  /**
   * Takes the lock, trying once a second. No connection is kept between tries:
   * a crowd signing in to one organisation, each holding a connection while it
   * waited, would leave the restore they are waiting for none to work with.
   * @returns The connection the lock lives on, which stays checked out.
   */
  private async acquireLock(
    name: string,
    organizationId: string,
    waitSeconds: number,
  ) {
    const client = (this.systemKnex as any).client;
    const deadline = Date.now() + waitSeconds * 1000;

    for (;;) {
      const connection = await client.acquireConnection();
      const scalar = async (sql: string, bindings: unknown[]) => {
        const [rows] = await this.systemKnex
          .raw(sql, bindings as any)
          .connection(connection);
        return Object.values(rows[0])[0];
      };
      let acquired: unknown = 0;
      try {
        acquired = await scalar('SELECT GET_LOCK(?, 0) AS ACQUIRED', [name]);
      } finally {
        if (acquired !== 1) await client.releaseConnection(connection);
      }
      if (acquired === 1) return { connection, scalar };

      if (Date.now() >= deadline) throw this.busy(organizationId);
      await new Promise((resolve) => setTimeout(resolve, LOCK_RETRY_MS));
    }
  }

  private busy(organizationId: string): ServiceError {
    return new ServiceError(
      ORGANIZATION_ARCHIVE_ERRORS.ORGANIZATION_ARCHIVE_BUSY,
      `Organisation ${organizationId} is busy being built, archived or restored. Try again shortly.`,
      null,
      HttpStatus.CONFLICT,
    );
  }

  private archiveFailed(organizationId: string, message: string): ServiceError {
    return new ServiceError(
      ORGANIZATION_ARCHIVE_ERRORS.ORGANIZATION_ARCHIVE_FAILED,
      message,
      { organizationId },
      HttpStatus.INTERNAL_SERVER_ERROR,
    );
  }
}

interface OrganizationLock {
  /** @throws If the lock's connection has gone, and the lock with it. */
  assertHeld(): Promise<void>;
}
