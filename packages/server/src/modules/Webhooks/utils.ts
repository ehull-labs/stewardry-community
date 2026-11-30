import { promises as dns } from 'dns';
import { isIP } from 'net';
import * as crypto from 'crypto';
import { BadRequestException } from '@nestjs/common';
import { events } from '@/common/events/events';
import {
  IGNORED_EVENT_NAME_PREFIX,
  MAX_PAYLOAD_ARRAY_LENGTH,
  MAX_PAYLOAD_DEPTH,
  NON_SUBSCRIBABLE_EVENT_GROUPS,
  SUBSCRIBABLE_EVENTS,
  WebhookSigningSecretPrefix,
} from './Webhooks.constants';
import { WebhookEventCatalogueItem } from './Webhooks.types';

/**
 * Hostnames that never legitimately host a customer webhook endpoint.
 */
const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'metadata.google.internal',
  '169.254.169.254',
  'fd00:ec2::254',
]);

/**
 * Suffixes that only ever resolve inside a private network.
 */
const BLOCKED_HOSTNAME_SUFFIXES = ['.local', '.localhost', '.internal'];

/**
 * The only privileged ports a public webhook endpoint may listen on.
 */
const ALLOWED_PRIVILEGED_PORTS = new Set([80, 443]);

/**
 * IPv4 ranges that are private, reserved or otherwise not routable on the
 * public internet, expressed as `[network, prefix length]`.
 */
const BLOCKED_IPV4_CIDRS: Array<[string, number]> = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];

/**
 * Reads a possibly-getter-backed property without letting it throw.
 * @param {object} value - The object to probe.
 * @param {string} key - The property name.
 * @returns {unknown} The property value or undefined when it cannot be read.
 */
function safeRead(value: object, key: string): unknown {
  try {
    return (value as Record<string, unknown>)[key];
  } catch {
    return undefined;
  }
}

/**
 * Converts a dotted-quad IPv4 address into its numeric value.
 * @param {string} address
 * @returns {number | null} The numeric address or null when it is malformed.
 */
function ipv4ToNumber(address: string): number | null {
  const parts = address.split('.');

  if (parts.length !== 4) {
    return null;
  }
  let result = 0;

  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) {
      return null;
    }
    const octet = Number(part);

    if (octet > 255) {
      return null;
    }
    // Plain arithmetic rather than bit shifts, `240.0.0.0` overflows a signed int32.
    result = result * 256 + octet;
  }
  return result;
}

/**
 * Expands an IPv6 address (including the `::ffff:1.2.3.4` form) into 16 bytes.
 * @param {string} address
 * @returns {number[] | null} The 16 address bytes or null when it is malformed.
 */
function parseIpv6(address: string): number[] | null {
  // Drop the zone index, e.g. `fe80::1%eth0`.
  const zoneAt = address.indexOf('%');
  let value = zoneAt === -1 ? address : address.slice(0, zoneAt);

  // Rewrite a trailing dotted quad into the two hex groups it stands for.
  const lastColonAt = value.lastIndexOf(':');

  if (lastColonAt !== -1 && value.slice(lastColonAt + 1).includes('.')) {
    const octets = value.slice(lastColonAt + 1).split('.');

    if (octets.length !== 4) {
      return null;
    }
    const numbers = octets.map((octet) => Number(octet));

    const isMalformed = numbers.some(
      (octet) => !Number.isInteger(octet) || octet < 0 || octet > 255,
    );

    if (isMalformed) {
      return null;
    }
    const high = ((numbers[0] << 8) | numbers[1]).toString(16);
    const low = ((numbers[2] << 8) | numbers[3]).toString(16);

    value = `${value.slice(0, lastColonAt + 1)}${high}:${low}`;
  }
  const halves = value.split('::');

  if (halves.length > 2) {
    return null;
  }
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  let groups: string[];

  if (halves.length === 2) {
    const missing = 8 - head.length - tail.length;

    if (missing < 0) {
      return null;
    }
    groups = [...head, ...new Array(missing).fill('0'), ...tail];
  } else {
    groups = head;
  }
  if (groups.length !== 8) {
    return null;
  }
  const bytes: number[] = [];

  for (const group of groups) {
    if (!/^[0-9a-fA-F]{1,4}$/.test(group)) {
      return null;
    }
    const number = parseInt(group, 16);

    bytes.push((number >> 8) & 0xff, number & 0xff);
  }
  return bytes;
}

/**
 * Determines whether an IPv4 address falls inside a blocked range.
 * @param {string} address
 * @returns {boolean}
 */
function isBlockedIpv4(address: string): boolean {
  const value = ipv4ToNumber(address);

  if (value === null) {
    return true;
  }
  return BLOCKED_IPV4_CIDRS.some(([network, prefix]) => {
    const base = ipv4ToNumber(network);

    if (base === null) {
      return false;
    }
    const size = Math.pow(2, 32 - prefix);

    return value >= base && value < base + size;
  });
}

/**
 * Determines whether an IPv6 address is loopback, link-local, unique-local,
 * multicast, unspecified, or an IPv4-mapped form of a blocked IPv4 range.
 * @param {string} address
 * @returns {boolean}
 */
function isBlockedIpv6(address: string): boolean {
  const bytes = parseIpv6(address);

  if (!bytes) {
    return true;
  }
  const hasZeroPrefix = bytes.slice(0, 10).every((byte) => byte === 0);

  // `::ffff:a.b.c.d` carries a real IPv4 address, judge it as one.
  if (hasZeroPrefix && bytes[10] === 0xff && bytes[11] === 0xff) {
    return isBlockedIpv4(bytes.slice(12).join('.'));
  }
  // `::`, `::1` and the deprecated `::a.b.c.d` IPv4-compatible block.
  if (hasZeroPrefix && bytes[10] === 0 && bytes[11] === 0) {
    return true;
  }
  // fc00::/7 unique-local.
  if ((bytes[0] & 0xfe) === 0xfc) {
    return true;
  }
  // fe80::/10 link-local.
  if (bytes[0] === 0xfe && (bytes[1] & 0xc0) === 0x80) {
    return true;
  }
  // ff00::/8 multicast.
  if (bytes[0] === 0xff) {
    return true;
  }
  return false;
}

/**
 * Determines whether a resolved IP address must not be dialled.
 * Anything that cannot be parsed is treated as blocked.
 * @param {string} address
 * @returns {boolean}
 */
export function isBlockedIpAddress(address: string): boolean {
  const version = isIP(address);

  if (version === 4) {
    return isBlockedIpv4(address);
  }
  if (version === 6) {
    return isBlockedIpv6(address);
  }
  return true;
}

/**
 * Normalizes a URL hostname for comparison: lower cased, without the IPv6
 * brackets and without the fully-qualified trailing dot.
 * @param {string} hostname
 * @returns {string}
 */
function normalizeHostname(hostname: string): string {
  let value = hostname.trim().toLowerCase();

  if (value.startsWith('[') && value.endsWith(']')) {
    value = value.slice(1, -1);
  }
  while (value.endsWith('.')) {
    value = value.slice(0, -1);
  }
  return value;
}

/**
 * Asserts the given url is a webhook target we are willing to dial.
 *
 * Called both when a subscription is registered and immediately before every
 * delivery attempt, since the DNS record behind a once-public hostname can be
 * re-pointed at an internal address at any time.
 * @param {string} url - The candidate target url.
 * @returns {Promise<void>}
 * @throws {BadRequestException} When the url is malformed or not publicly routable.
 */
export async function assertSafeWebhookUrl(url: string): Promise<void> {
  let parsed: URL;

  try {
    parsed = new URL(url);
  } catch {
    throw new BadRequestException('The webhook target url is not a valid url.');
  }
  const isProduction = process.env.NODE_ENV === 'production';
  const isPlainHttpAllowed = parsed.protocol === 'http:' && !isProduction;

  if (parsed.protocol !== 'https:' && !isPlainHttpAllowed) {
    throw new BadRequestException(
      'The webhook target url must use the https protocol.',
    );
  }
  if (parsed.username || parsed.password) {
    throw new BadRequestException(
      'The webhook target url must not embed credentials.',
    );
  }
  if (parsed.port) {
    const port = Number(parsed.port);

    if (!Number.isInteger(port) || port <= 0 || port > 65535) {
      throw new BadRequestException(
        'The webhook target url has an invalid port.',
      );
    }
    if (port < 1024 && !ALLOWED_PRIVILEGED_PORTS.has(port)) {
      throw new BadRequestException(
        'The webhook target url must not point to a privileged port other than 80 or 443.',
      );
    }
  }
  const hostname = normalizeHostname(parsed.hostname);

  if (!hostname) {
    throw new BadRequestException('The webhook target url has no hostname.');
  }
  const isBlockedHostname =
    BLOCKED_HOSTNAMES.has(hostname) ||
    BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => hostname.endsWith(suffix));

  if (isBlockedHostname) {
    throw new BadRequestException(
      `The webhook target host "${hostname}" is not reachable from the public internet.`,
    );
  }
  let addresses: Array<{ address: string }>;

  try {
    addresses = await dns.lookup(hostname, { all: true });
  } catch {
    throw new BadRequestException(
      `The webhook target host "${hostname}" could not be resolved.`,
    );
  }
  if (!addresses.length) {
    throw new BadRequestException(
      `The webhook target host "${hostname}" did not resolve to any address.`,
    );
  }
  // Every resolved address has to be public, a single private one poisons the host.
  for (const { address } of addresses) {
    if (isBlockedIpAddress(address)) {
      throw new BadRequestException(
        `The webhook target host "${hostname}" resolves to the non-public address ${address}.`,
      );
    }
  }
}

/**
 * Recursively converts one event payload value into something safe to store as
 * json and hand to Redis.
 * @param {any} value - The value being sanitized.
 * @param {number} depth - Current nesting depth.
 * @param {WeakSet<object>} seen - Ancestors on the current branch, guards cycles.
 * @returns {any} The sanitized value, or undefined when it must be dropped.
 */
function sanitizeValue(value: any, depth: number, seen: WeakSet<object>): any {
  if (value === null || value === undefined) {
    return null;
  }
  const type = typeof value;

  if (type === 'function' || type === 'symbol') {
    return undefined;
  }
  if (type === 'bigint') {
    return value.toString();
  }
  if (type !== 'object') {
    return value;
  }
  if (depth > MAX_PAYLOAD_DEPTH) {
    return undefined;
  }
  // Knex transactions (and anything holding one) never leave the process.
  if (safeRead(value, 'executionPromise') !== undefined) {
    return undefined;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Buffer.isBuffer(value)) {
    return undefined;
  }
  if (seen.has(value)) {
    return undefined;
  }
  // Objection model instances know how to flatten themselves.
  if (typeof safeRead(value, '$toJson') === 'function') {
    seen.add(value);
    try {
      return sanitizeValue(value.$toJson(), depth, seen);
    } catch {
      return undefined;
    } finally {
      seen.delete(value);
    }
  }
  seen.add(value);

  try {
    if (Array.isArray(value)) {
      return value
        .slice(0, MAX_PAYLOAD_ARRAY_LENGTH)
        .map((item) => sanitizeValue(item, depth + 1, seen))
        .filter((item) => item !== undefined);
    }
    const result: Record<string, any> = {};

    for (const key of Object.keys(value)) {
      if (key === 'trx') {
        continue;
      }
      const sanitized = sanitizeValue(value[key], depth + 1, seen);

      if (sanitized !== undefined) {
        result[key] = sanitized;
      }
    }
    return result;
  } finally {
    seen.delete(value);
  }
}

/**
 * Turns a raw domain event payload into a bounded, cycle-free plain object.
 *
 * Drops the transaction handle, anything holding one, functions and buffers,
 * flattens Objection models, and caps depth and array length so a fat domain
 * graph cannot blow up the queued job.
 * @param {any} payload - The raw event payload.
 * @returns {Record<string, any>} A plain object safe to persist and enqueue.
 */
export function sanitizeEventPayload(payload: any): Record<string, any> {
  const sanitized = sanitizeValue(payload, 0, new WeakSet<object>());

  if (
    sanitized !== null &&
    sanitized !== undefined &&
    typeof sanitized === 'object' &&
    !Array.isArray(sanitized)
  ) {
    return sanitized as Record<string, any>;
  }
  // Scalar and array payloads still have to land in a json object column.
  return { value: sanitized === undefined ? null : sanitized };
}

/**
 * Indexes the nested event registry by wire name, so an allow listed name can
 * be described with the group and dotted key it was declared under.
 * Duplicated event names collapse onto their first occurrence.
 * @returns {Map<string, { group: string; key: string }>}
 */
function indexEventRegistry(): Map<string, { group: string; key: string }> {
  const index = new Map<string, { group: string; key: string }>();

  Object.entries(events).forEach(([group, groupEvents]) => {
    if (!groupEvents || typeof groupEvents !== 'object') {
      return;
    }
    Object.entries(groupEvents as Record<string, unknown>).forEach(
      ([key, name]) => {
        if (typeof name !== 'string' || index.has(name)) {
          return;
        }
        index.set(name, { group, key: `${group}.${key}` });
      },
    );
  });
  return index;
}

/**
 * Builds the catalogue out of the curated allow list.
 *
 * The registry is only consulted to describe an allow listed name, never to
 * discover one: an event that is not in `SUBSCRIBABLE_EVENTS`, or that sits in
 * a denied group, never becomes subscribable.
 * @returns {WebhookEventCatalogueItem[]}
 */
function buildSubscribableEvents(): WebhookEventCatalogueItem[] {
  const registry = indexEventRegistry();
  const catalogue = new Map<string, WebhookEventCatalogueItem>();

  SUBSCRIBABLE_EVENTS.forEach((name) => {
    if (catalogue.has(name) || name.startsWith(IGNORED_EVENT_NAME_PREFIX)) {
      return;
    }
    const declaration = registry.get(name);

    // An allow listed name that no longer exists in the registry is dropped
    // rather than advertised, it could never be delivered anyway.
    if (!declaration) {
      return;
    }
    if (NON_SUBSCRIBABLE_EVENT_GROUPS.includes(declaration.group)) {
      return;
    }
    catalogue.set(name, {
      name,
      group: declaration.group,
      key: declaration.key,
    });
  });
  return Array.from(catalogue.values());
}

/**
 * The catalogue and its lookup set are derived from module level constants, so
 * they are built once and reused by every request and every emitted event.
 */
let subscribableEventsCache: WebhookEventCatalogueItem[] | null = null;
let subscribableEventNamesCache: Set<string> | null = null;

/**
 * Retrieves the curated catalogue of the events a webhook may subscribe to.
 * @returns {WebhookEventCatalogueItem[]}
 */
export function getSubscribableEvents(): WebhookEventCatalogueItem[] {
  if (!subscribableEventsCache) {
    subscribableEventsCache = buildSubscribableEvents();
  }
  return subscribableEventsCache;
}

/**
 * Determines whether the given event name can be subscribed to.
 *
 * Sits on the emit path of every domain event, so it resolves against a set
 * built once rather than walking the catalogue.
 * @param {string} eventName
 * @returns {boolean}
 */
export function isSubscribableEvent(eventName: string): boolean {
  if (!subscribableEventNamesCache) {
    subscribableEventNamesCache = new Set(
      getSubscribableEvents().map((event) => event.name),
    );
  }
  return subscribableEventNamesCache.has(eventName);
}

/**
 * Mints a new per-subscription signing secret.
 * @returns {string}
 */
export function generateSigningSecret(): string {
  return `${WebhookSigningSecretPrefix}${crypto.randomBytes(32).toString('hex')}`;
}

/**
 * Signs the raw request body the way receivers are expected to verify it:
 * `HMAC-SHA256("<timestamp>.<raw json body>", signingSecret)`.
 * @param {string} signingSecret - The subscription signing secret.
 * @param {number} timestamp - Unix timestamp in seconds sent on the request.
 * @param {string} rawBody - The exact json body being posted.
 * @returns {string} The hex encoded digest.
 */
export function signWebhookPayload(
  signingSecret: string,
  timestamp: number,
  rawBody: string,
): string {
  return crypto
    .createHmac('sha256', signingSecret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');
}

/**
 * Truncates a response body down to what the delivery row is allowed to keep.
 * @param {unknown} body - The raw response body.
 * @param {number} maxLength - Maximum number of characters to keep.
 * @returns {string | null}
 */
export function truncateResponseBody(
  body: unknown,
  maxLength: number,
): string | null {
  if (body === null || body === undefined) {
    return null;
  }
  const value = typeof body === 'string' ? body : JSON.stringify(body);

  if (!value) {
    return null;
  }
  return value.length > maxLength ? value.slice(0, maxLength) : value;
}
