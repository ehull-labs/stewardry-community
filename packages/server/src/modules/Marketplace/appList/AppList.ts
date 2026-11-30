/**
 * The app list: an optional, signed list of marketplace apps published by an
 * outside provider, which this instance copies into `marketplace_apps`.
 *
 * Everything here is pure (no database, no network), so the rules of a sync
 * can be tested on their own. The format is documented in APP_LIST.md next to
 * this file.
 */
import * as crypto from 'crypto';
import { findUnknownScopes, USER_ONLY_SCOPES } from '@/common/types/Scopes';
import { AppSource, AppStatus } from '../Marketplace.types';

export const APP_LIST_VERSION = 1;

/** The response header carrying the base64 Ed25519 signature of the body. */
export const APP_LIST_SIGNATURE_HEADER = 'x-app-list-signature';

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** One listing as the provider publishes it, in `marketplace_apps` column names. */
export interface AppListEntry {
  slug: string;
  name: string;
  publisher_name?: string;
  short_description?: string | null;
  description?: string | null;
  icon_url?: string | null;
  website_url?: string | null;
  support_url?: string | null;
  launch_url?: string | null;
  scopes_requested?: string[];
  webhook_url?: string | null;
  webhook_events?: string[] | null;
  redirect_uri?: string | null;
  install_url?: string | null;
  requires_entitlement?: boolean;
  launch_includes_user?: boolean;
  launch_includes_manage?: boolean;
  status: 'published' | 'suspended';
  on_sale?: boolean;
  price_summary?: string | null;
}

export interface ParsedAppList {
  issuedAt: Date;
  apps: AppListEntry[];
  /** Scopes dropped because this instance doesn't know them or apps may not hold them. */
  droppedScopes: { slug: string; scopes: string[] }[];
}

export class AppListError extends Error {}

/**
 * The public key from its setting: base64 of the DER SPKI, on one line.
 * @throws {AppListError} When the value isn't an Ed25519 public key.
 */
export function appListPublicKeyFrom(value: string): crypto.KeyObject {
  let key: crypto.KeyObject;
  try {
    key = crypto.createPublicKey({
      key: Buffer.from(value.trim(), 'base64'),
      format: 'der',
      type: 'spki',
    });
  } catch {
    throw new AppListError(
      'MARKETPLACE_APP_LIST_PUBLIC_KEY is not a base64 DER (SPKI) public key.',
    );
  }
  if (key.asymmetricKeyType !== 'ed25519') {
    throw new AppListError(
      'MARKETPLACE_APP_LIST_PUBLIC_KEY must be an Ed25519 key.',
    );
  }
  return key;
}

/**
 * Whether the signature is the provider's, over exactly these bytes.
 */
export function isAppListSignatureValid(
  body: Buffer,
  signature: string | undefined | null,
  key: crypto.KeyObject,
): boolean {
  if (!signature || typeof signature !== 'string') return false;
  try {
    return crypto.verify(
      null,
      body,
      key,
      Buffer.from(signature.trim(), 'base64'),
    );
  } catch {
    return false;
  }
}

const isNullableString = (value: unknown) =>
  value === undefined || value === null || typeof value === 'string';

const isStringList = (value: unknown) =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

/**
 * Parses a verified body. Any malformed listing rejects the whole list: a
 * partial copy would unlist the apps that failed.
 * @throws {AppListError}
 */
export function parseAppList(body: Buffer): ParsedAppList {
  let raw: any;
  try {
    raw = JSON.parse(body.toString('utf8'));
  } catch {
    throw new AppListError('The app list is not valid JSON.');
  }
  if (!raw || typeof raw !== 'object' || raw.version !== APP_LIST_VERSION) {
    throw new AppListError(`The app list version is not ${APP_LIST_VERSION}.`);
  }
  const issuedAt = new Date(raw.issued_at);
  if (typeof raw.issued_at !== 'string' || Number.isNaN(issuedAt.getTime())) {
    throw new AppListError('The app list has no valid issued_at.');
  }
  if (!Array.isArray(raw.apps)) {
    throw new AppListError('The app list has no apps array.');
  }
  const seen = new Set<string>();
  const droppedScopes: ParsedAppList['droppedScopes'] = [];

  const apps = raw.apps.map((entry: any, index: number): AppListEntry => {
    const where = `App list entry ${index}`;
    if (!entry || typeof entry !== 'object') {
      throw new AppListError(`${where} is not an object.`);
    }
    if (typeof entry.slug !== 'string' || !SLUG_PATTERN.test(entry.slug)) {
      throw new AppListError(`${where} has no valid slug.`);
    }
    if (seen.has(entry.slug)) {
      throw new AppListError(`The app list names "${entry.slug}" twice.`);
    }
    seen.add(entry.slug);

    if (typeof entry.name !== 'string' || !entry.name.trim()) {
      throw new AppListError(`"${entry.slug}" has no name.`);
    }
    if (entry.status !== 'published' && entry.status !== 'suspended') {
      throw new AppListError(
        `"${entry.slug}" has status "${entry.status}", not published or suspended.`,
      );
    }
    for (const field of [
      'publisher_name',
      'short_description',
      'description',
      'icon_url',
      'website_url',
      'support_url',
      'launch_url',
      'webhook_url',
      'redirect_uri',
      'install_url',
      'price_summary',
    ]) {
      if (!isNullableString(entry[field])) {
        throw new AppListError(`"${entry.slug}" has a malformed ${field}.`);
      }
    }
    for (const field of ['scopes_requested', 'webhook_events']) {
      if (
        entry[field] !== undefined &&
        entry[field] !== null &&
        !isStringList(entry[field])
      ) {
        throw new AppListError(`"${entry.slug}" has a malformed ${field}.`);
      }
    }
    for (const field of [
      'requires_entitlement',
      'launch_includes_user',
      'launch_includes_manage',
      'on_sale',
    ]) {
      if (entry[field] !== undefined && typeof entry[field] !== 'boolean') {
        throw new AppListError(`"${entry.slug}" has a malformed ${field}.`);
      }
    }
    // A newer provider may list a scope this instance doesn't know yet. It is
    // left out rather than refusing the list, so the app can still be granted
    // what this instance understands. Scopes only a person may hold are
    // dropped the same way.
    if (Array.isArray(entry.scopes_requested)) {
      const unknown = findUnknownScopes(entry.scopes_requested);
      const reserved = entry.scopes_requested.filter((scope: string) =>
        (USER_ONLY_SCOPES as string[]).includes(scope),
      );
      const dropped = [...new Set([...unknown, ...reserved])];
      if (dropped.length > 0) {
        droppedScopes.push({ slug: entry.slug, scopes: dropped });
        entry.scopes_requested = entry.scopes_requested.filter(
          (scope: string) => !dropped.includes(scope),
        );
      }
    }
    return entry as AppListEntry;
  });

  return { issuedAt, apps, droppedScopes };
}

/** What a sync needs to know about a row already here. */
export interface ExistingAppRow {
  id: number;
  slug: string;
  source: AppSource | string;
  status: AppStatus | string;
  scopesRequested: string[] | null;
  installUrl: string | null;
  publishedAt: Date | null;
}

export interface AppListUpsert {
  slug: string;
  /** The row to patch, or absent to insert. */
  existingId?: number;
  /** Model attributes (camelCase) to write. */
  fields: Record<string, unknown>;
  /** Listed suspended: revoke every active installation. */
  revokeInstallations: boolean;
  /** Set when the scope ceiling lost scopes: narrow every grant to these. */
  narrowScopesTo: string[] | null;
  /** Set when the install url moved, so the operator can redeliver keys. */
  installUrlChanged: { from: string | null; to: string | null } | null;
}

export interface AppListPlan {
  upserts: AppListUpsert[];
  /** App-list rows the list no longer names: hidden, installations kept. */
  unlistIds: number[];
}

/** Listing fields and the model attribute each one lands in. */
const FIELD_MAP: Record<string, string> = {
  name: 'name',
  publisher_name: 'publisherName',
  short_description: 'shortDescription',
  description: 'description',
  icon_url: 'iconUrl',
  website_url: 'websiteUrl',
  support_url: 'supportUrl',
  launch_url: 'launchUrl',
  scopes_requested: 'scopesRequested',
  webhook_url: 'webhookUrl',
  webhook_events: 'webhookEvents',
  redirect_uri: 'redirectUri',
  install_url: 'installUrl',
  requires_entitlement: 'requiresEntitlement',
  launch_includes_user: 'launchIncludesUser',
  launch_includes_manage: 'launchIncludesManage',
  on_sale: 'onSale',
  price_summary: 'priceSummary',
};

/**
 * Works out what applying a verified list changes, without changing anything.
 *
 * - Rows are matched by slug, so a local row the list names is taken over and
 *   keeps its id, and with it every installation and key.
 * - Only fields the listing carries are written: a field the provider leaves
 *   out keeps this instance's value.
 * - An app-list row the list no longer names is unlisted: hidden from the
 *   marketplace, installations untouched. A local row it doesn't name is left
 *   alone.
 */
export function planAppListSync(
  existing: ExistingAppRow[],
  apps: AppListEntry[],
  now: Date,
): AppListPlan {
  const bySlug = new Map(existing.map((row) => [row.slug, row]));
  const listed = new Set(apps.map((app) => app.slug));

  const upserts = apps.map((entry): AppListUpsert => {
    const row = bySlug.get(entry.slug);
    const fields: Record<string, unknown> = {
      source: AppSource.AppList,
      status:
        entry.status === 'suspended'
          ? AppStatus.Suspended
          : AppStatus.Published,
    };
    for (const [key, attribute] of Object.entries(FIELD_MAP)) {
      if (key in entry && entry[key] !== undefined) {
        fields[attribute] = entry[key];
      }
    }
    if (fields.webhookEvents === null) fields.webhookEvents = [];
    if (fields.scopesRequested === null) fields.scopesRequested = [];

    if (!row) {
      fields.slug = entry.slug;
      fields.publisherName = fields.publisherName ?? '';
      fields.scopesRequested = fields.scopesRequested ?? [];
    }
    if (fields.status === AppStatus.Published && !row?.publishedAt) {
      fields.publishedAt = now;
    }

    let narrowScopesTo: string[] | null = null;
    if (row && Array.isArray(fields.scopesRequested)) {
      const next = fields.scopesRequested as string[];
      const lost = (row.scopesRequested || []).filter(
        (scope) => !next.includes(scope),
      );
      if (lost.length > 0) narrowScopesTo = next;
    }

    let installUrlChanged: AppListUpsert['installUrlChanged'] = null;
    if (
      row &&
      'installUrl' in fields &&
      (fields.installUrl ?? null) !== (row.installUrl ?? null)
    ) {
      installUrlChanged = {
        from: row.installUrl ?? null,
        to: (fields.installUrl as string) ?? null,
      };
    }

    return {
      slug: entry.slug,
      existingId: row?.id,
      fields,
      revokeInstallations: entry.status === 'suspended',
      narrowScopesTo,
      installUrlChanged,
    };
  });

  const unlistIds = existing
    .filter(
      (row) =>
        row.source === AppSource.AppList &&
        !listed.has(row.slug) &&
        row.status !== AppStatus.Unlisted &&
        // Suspended is final: a list that later drops the app doesn't soften it.
        row.status !== AppStatus.Suspended,
    )
    .map((row) => row.id);

  return { upserts, unlistIds };
}
