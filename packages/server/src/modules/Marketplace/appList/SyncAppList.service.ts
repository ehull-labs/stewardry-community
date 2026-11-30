import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { Knex } from 'knex';
import { GenerateApiKey } from '@/modules/Auth/commands/GenerateApiKey.service';
import { MarketplaceApp } from '../models/MarketplaceApp.model';
import { AppInstallation } from '../models/AppInstallation.model';
import { AppSource, AppStatus, InstallationStatus } from '../Marketplace.types';
import { APP_LIST_FETCH_TIMEOUT_MS, APP_LIST_MAX_BYTES } from '../constants';
import { ContainAppInstallationsService } from '../commands/ContainAppInstallations.service';
import {
  APP_LIST_SIGNATURE_HEADER,
  APP_LIST_VERSION,
  AppListError,
  AppListPlan,
  appListPublicKeyFrom,
  isAppListSignatureValid,
  parseAppList,
  planAppListSync,
} from './AppList';

const STATE_TABLE = 'marketplace_app_list_state';

export interface AppListSyncResult {
  applied: boolean;
  /** Why nothing changed, when nothing did. */
  reason?: string;
  issuedAt?: string;
  added: string[];
  updated: string[];
  unlisted: string[];
  suspended: string[];
  revokedInstallations: number;
  narrowedInstallations: number;
  /** Apps whose install url moved: existing keys stay where they were. */
  installUrlChanged: string[];
}

const emptyResult = (reason?: string): AppListSyncResult => ({
  applied: false,
  reason,
  added: [],
  updated: [],
  unlisted: [],
  suspended: [],
  revokedInstallations: 0,
  narrowedInstallations: 0,
  installUrlChanged: [],
});

/**
 * Copies the signed app list into `marketplace_apps`.
 *
 * Nothing changes unless the list is signed by the configured key, well
 * formed, and no older than the last one applied. On any failure the last
 * verified copy stays in place and a warning is logged.
 */
@Injectable()
export class SyncAppListService {
  private readonly logger = new Logger(SyncAppListService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly containAppInstallations: ContainAppInstallationsService,
    private readonly generateApiKey: GenerateApiKey,

    @Inject(MarketplaceApp.name)
    private readonly marketplaceAppModel: typeof MarketplaceApp,

    @Inject(AppInstallation.name)
    private readonly appInstallationModel: typeof AppInstallation,
  ) {}

  private setting(name: string): string {
    return (this.configService.get<string>(name) || '').trim();
  }

  /** Whether both settings are present. Without them nothing is synced. */
  public isConfigured(): boolean {
    return Boolean(
      this.setting('MARKETPLACE_APP_LIST_URL') &&
        this.setting('MARKETPLACE_APP_LIST_PUBLIC_KEY'),
    );
  }

  /**
   * Fetches, verifies and applies the app list.
   * @returns {Promise<AppListSyncResult>}
   */
  public async sync(): Promise<AppListSyncResult> {
    if (!this.isConfigured()) {
      return emptyResult(
        'MARKETPLACE_APP_LIST_URL and MARKETPLACE_APP_LIST_PUBLIC_KEY are not both set.',
      );
    }
    try {
      return await this.fetchAndApply();
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `App list not applied, keeping the last verified copy: ${reason}`,
      );
      return emptyResult(reason);
    }
  }

  private async fetchAndApply(): Promise<AppListSyncResult> {
    const key = appListPublicKeyFrom(
      this.setting('MARKETPLACE_APP_LIST_PUBLIC_KEY'),
    );
    const response = await axios.get(this.setting('MARKETPLACE_APP_LIST_URL'), {
      responseType: 'arraybuffer',
      timeout: APP_LIST_FETCH_TIMEOUT_MS,
      maxContentLength: APP_LIST_MAX_BYTES,
      // Parsed by hand: the signature covers the bytes exactly as received.
      transformResponse: (data) => data,
      validateStatus: () => true,
    });
    if (response.status !== 200) {
      throw new AppListError(`The app list answered HTTP ${response.status}.`);
    }
    const body = Buffer.from(response.data);
    const signature = response.headers?.[APP_LIST_SIGNATURE_HEADER];

    if (!isAppListSignatureValid(body, signature, key)) {
      throw new AppListError(
        'The app list signature is missing or does not match the configured key.',
      );
    }
    return this.apply(body);
  }

  /**
   * Applies a body whose signature has been verified.
   * @param {Buffer} body
   */
  public async apply(body: Buffer): Promise<AppListSyncResult> {
    const list = parseAppList(body);

    for (const { slug, scopes } of list.droppedScopes) {
      this.logger.warn(
        `App list: "${slug}" asks for scopes this instance can't grant, left out: ${scopes.join(', ')}.`,
      );
    }
    const knex = this.marketplaceAppModel.knex();
    const state = await knex(STATE_TABLE).orderBy('id').first();

    if (state?.lastIssuedAt && list.issuedAt < new Date(state.lastIssuedAt)) {
      throw new AppListError(
        `The app list was issued at ${list.issuedAt.toISOString()}, before the one ` +
          `already applied (${new Date(state.lastIssuedAt).toISOString()}).`,
      );
    }
    const existing = await this.marketplaceAppModel
      .query()
      .select(
        'id',
        'slug',
        'source',
        'status',
        'scopesRequested',
        'installUrl',
        'publishedAt',
      );
    const now = new Date();
    const plan = planAppListSync(existing as any, list.apps, now);
    const result = emptyResult();

    let narrowedInstallations = 0;
    await this.marketplaceAppModel.transaction(
      async (trx: Knex.Transaction) => {
        narrowedInstallations = await this.write(plan, trx, result);

        const fields = { lastIssuedAt: list.issuedAt, lastAppliedAt: now };
        if (state) {
          await trx(STATE_TABLE)
            .where('id', state.id)
            .update({ ...fields, updatedAt: now });
        } else {
          await trx(STATE_TABLE).insert({
            ...fields,
            createdAt: now,
            updatedAt: now,
          });
        }
      },
    );
    result.narrowedInstallations = narrowedInstallations;

    await this.afterCommit(plan, result);
    result.applied = true;
    result.issuedAt = list.issuedAt.toISOString();
    this.logger.log(
      `App list applied (issued ${result.issuedAt}): ${result.added.length} added, ` +
        `${result.updated.length} updated, ${result.unlisted.length} unlisted, ` +
        `${result.suspended.length} suspended, ${result.revokedInstallations} installations revoked, ` +
        `${result.narrowedInstallations} narrowed.`,
    );
    return result;
  }

  /** After commit: containment calls each app and must not hold the transaction. */
  private async afterCommit(
    plan: AppListPlan,
    result: AppListSyncResult,
  ): Promise<void> {
    for (const upsert of plan.upserts.filter((u) => u.revokeInstallations)) {
      const app = await this.marketplaceAppModel
        .query()
        .findOne({ slug: upsert.slug });
      if (!app) continue;
      result.revokedInstallations +=
        await this.containAppInstallations.containActiveInstallations(app.id);
    }
    for (const upsert of plan.upserts.filter((u) => u.installUrlChanged)) {
      result.installUrlChanged.push(upsert.slug);
      this.logger.warn(
        `App list: "${upsert.slug}" install url changed from ` +
          `${upsert.installUrlChanged.from ?? '(none)'} to ${upsert.installUrlChanged.to ?? '(none)'}. ` +
          'New installations deliver to the new url; existing keys stay where they are until redelivered.',
      );
    }
  }

  /**
   * Registers the apps in a local manifest, for an instance with no app list.
   *
   * The manifest has the app list's shape (`version` and `apps`, with
   * `issued_at` optional) and isn't signed: whoever runs the command is
   * trusted. Apps are added or updated as local rows, so a later app list
   * doesn't unlist them; nothing missing from the manifest is touched. A slug
   * the app list already manages is refused, since the next sync would
   * overwrite it.
   * @param {Buffer} body - The manifest file's contents.
   */
  public async importManifest(body: Buffer): Promise<AppListSyncResult> {
    let raw: any;
    try {
      raw = JSON.parse(body.toString('utf8'));
    } catch {
      throw new AppListError('The manifest is not valid JSON.');
    }
    const now = new Date();
    if (raw && typeof raw === 'object' && raw.issued_at === undefined) {
      raw.issued_at = now.toISOString();
    }
    if (raw && typeof raw === 'object' && raw.version === undefined) {
      raw.version = APP_LIST_VERSION;
    }
    const list = parseAppList(Buffer.from(JSON.stringify(raw)));
    for (const { slug, scopes } of list.droppedScopes) {
      this.logger.warn(
        `Manifest: "${slug}" asks for scopes this instance can't grant, left out: ${scopes.join(', ')}.`,
      );
    }
    const existing = await this.marketplaceAppModel
      .query()
      .select(
        'id',
        'slug',
        'source',
        'status',
        'scopesRequested',
        'installUrl',
        'publishedAt',
      );
    const managed = list.apps
      .map((app) => existing.find((row) => row.slug === app.slug))
      .filter((row) => row?.source === AppSource.AppList)
      .map((row) => row.slug);
    if (managed.length > 0) {
      throw new AppListError(
        `The app list manages ${managed.join(', ')}; change it there instead.`,
      );
    }
    const planned = planAppListSync(existing as any, list.apps, now);
    const plan: AppListPlan = {
      upserts: planned.upserts.map((upsert) => ({
        ...upsert,
        fields: { ...upsert.fields, source: AppSource.Local },
      })),
      unlistIds: [],
    };
    const result = emptyResult();
    await this.marketplaceAppModel.transaction(
      async (trx: Knex.Transaction) => {
        result.narrowedInstallations = await this.write(plan, trx, result);
      },
    );
    await this.afterCommit(plan, result);
    result.applied = true;
    return result;
  }

  /**
   * Writes the plan's rows, and narrows the grants of apps that lost scopes.
   * @returns {Promise<number>} The number of installations narrowed.
   */
  private async write(
    plan: AppListPlan,
    trx: Knex.Transaction,
    result: AppListSyncResult,
  ): Promise<number> {
    let narrowed = 0;

    for (const upsert of plan.upserts) {
      let appId = upsert.existingId;
      if (appId) {
        await this.marketplaceAppModel
          .query(trx)
          .patch(upsert.fields as any)
          .where('id', appId);
        result.updated.push(upsert.slug);
      } else {
        const inserted = await this.marketplaceAppModel
          .query(trx)
          .insert(upsert.fields as any);
        appId = inserted.id;
        result.added.push(upsert.slug);
      }
      if (upsert.revokeInstallations) result.suspended.push(upsert.slug);

      if (upsert.narrowScopesTo) {
        narrowed += await this.narrowInstallations(
          appId,
          upsert.narrowScopesTo,
          trx,
        );
      }
    }
    if (plan.unlistIds.length > 0) {
      const rows = await this.marketplaceAppModel
        .query(trx)
        .whereIn('id', plan.unlistIds)
        .select('slug');
      await this.marketplaceAppModel
        .query(trx)
        .whereIn('id', plan.unlistIds)
        .patch({ status: AppStatus.Unlisted } as any);
      result.unlisted.push(...rows.map((row) => row.slug));
    }
    return narrowed;
  }

  /**
   * Narrows every live grant of the app, and its keys, to the new ceiling.
   * Narrowing needs no approval; widening never happens here.
   */
  private async narrowInstallations(
    appId: number,
    ceiling: string[],
    trx: Knex.Transaction,
  ): Promise<number> {
    const installations = await this.appInstallationModel
      .query(trx)
      .where({ appId })
      .whereNot('status', InstallationStatus.Uninstalled);
    let narrowed = 0;

    for (const installation of installations) {
      const granted = installation.scopesGranted || [];
      const next = granted.filter((scope) => ceiling.includes(scope));
      // What was offered narrows too, so a scope the listing drops and later
      // asks for again is put to the organisation afresh.
      const offered = installation.scopesOffered;
      const nextOffered = offered?.filter((scope) => ceiling.includes(scope));
      const offeredNarrowed =
        !!offered && nextOffered.length !== offered.length;
      if (next.length === granted.length) {
        if (offeredNarrowed) {
          await this.appInstallationModel
            .query(trx)
            .patch({ scopesOffered: nextOffered } as any)
            .where('id', installation.id);
        }
        continue;
      }

      await this.appInstallationModel
        .query(trx)
        .patch({
          scopesGranted: next,
          ...(offered ? { scopesOffered: nextOffered } : {}),
        } as any)
        .where('id', installation.id);
      await this.generateApiKey.narrowScopesByInstallation(
        installation.id,
        installation.tenantId,
        ceiling,
        trx,
      );
      narrowed += 1;
    }
    return narrowed;
  }
}
