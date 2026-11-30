import * as Sentry from '@sentry/nestjs';
import { configured } from './common/config/configured';

const SENTRY_EU_HOST_SUFFIX = '.ingest.de.sentry.io';

/**
 * Whether crash reports may be sent to this DSN's host.
 *
 * The rule is not "is this Sentry?" — it is "does this leave somewhere we
 * have told customers about?". Sentry's EU region qualifies because the
 * privacy notice names it. A GlitchTip on our own hardware qualifies better:
 * the reports never leave the building, and the notice can go back to saying
 * that nothing leaves the UK at all.
 *
 * A self-hosted host has to be named explicitly in `SENTRY_SELF_HOSTED_HOST`
 * rather than inferred from the DSN — from a private address range, say. The
 * failure this guards against is a US DSN pasted in by mistake, and inference
 * would wave through anything that happened to look internal. Naming the host
 * makes accepting it a decision somebody took, which is the point.
 *
 * @param {string} dsn The DSN to check.
 * @param {string} [selfHostedHost] Hostname of our own instance, if any.
 * @returns {boolean} True when the host is permitted.
 */
export function isPermittedSentryDsn(
  dsn: string,
  selfHostedHost?: string,
): boolean {
  try {
    const { hostname } = new URL(dsn);
    const host = hostname.toLowerCase();
    const ours = selfHostedHost?.trim().toLowerCase();

    if (ours && host === ours) {
      return true;
    }

    return host === 'de.sentry.io' || host.endsWith(SENTRY_EU_HOST_SUFFIX);
  } catch (error) {
    return false;
  }
}

/**
 * Headers worth keeping. Everything else goes.
 *
 * A denylist was the original shape here and it fails open: it named
 * `authorization`, `cookie` and `x-api-key`, and the session JWT travels in
 * `x-access-token` (webapp/src/services/axios.tsx), so every event would have
 * carried a live token. The next header anyone adds would be sent by default
 * too. An allowlist fails closed instead — a header nobody thought about is
 * dropped rather than transmitted, and the cost of being wrong is a missing
 * diagnostic rather than a leaked credential.
 */
const KEPT_HEADERS = [
  'accept',
  'accept-encoding',
  'accept-language',
  'content-length',
  'content-type',
  'referer',
  'user-agent',
];

export function stripRequestData(event: Sentry.ErrorEvent): Sentry.ErrorEvent {
  if (!event.request) {
    return event;
  }
  const request = { ...event.request };

  delete request.data;
  delete request.cookies;
  // Filters and search terms live in the query string, and a search term in an
  // accounting app is a customer's name often enough to matter.
  delete request.query_string;

  const headers = Object.fromEntries(
    Object.entries(request.headers || {}).filter(([key]) =>
      KEPT_HEADERS.includes(key.toLowerCase()),
    ),
  );

  request.headers = headers;

  return {
    ...event,
    request,
  };
}

/**
 * Drops console breadcrumbs, and the query string from HTTP ones.
 *
 * @sentry/node records console output as breadcrumbs by default, and this
 * server still has around forty raw console calls — one of which prints a
 * customer's item names and costs once per row of a financial report. Those
 * would ride along with every event from the same request. Until the console
 * calls are gone, console output is not something to ship anywhere.
 *
 * @param {Sentry.Breadcrumb} breadcrumb
 * @returns {Sentry.Breadcrumb | null} The breadcrumb, or null to drop it.
 */
export function scrubBreadcrumb(
  breadcrumb: Sentry.Breadcrumb,
): Sentry.Breadcrumb | null {
  if (breadcrumb.category === 'console') {
    return null;
  }
  if (breadcrumb.data?.url) {
    return {
      ...breadcrumb,
      data: {
        ...breadcrumb.data,
        url: String(breadcrumb.data.url).split('?')[0],
      },
    };
  }

  return breadcrumb;
}

export function initSentryFromEnv(): boolean {
  const dsn = configured(process.env.SENTRY_DSN);

  if (!dsn) {
    return false;
  }
  if (
    !isPermittedSentryDsn(dsn, configured(process.env.SENTRY_SELF_HOSTED_HOST))
  ) {
    console.warn(
      'Sentry disabled: SENTRY_DSN must be an EU-region Sentry DSN, or its ' +
        'host must match SENTRY_SELF_HOSTED_HOST.',
    );
    return false;
  }
  Sentry.init({
    dsn,
    environment:
      configured(process.env.SENTRY_ENVIRONMENT) ||
      configured(process.env.NODE_ENV) ||
      'production',
    release:
      configured(process.env.SENTRY_RELEASE) ||
      configured(process.env.GIT_COMMIT),
    enableLogs: true,
    sendDefaultPii: false,
    beforeSend: stripRequestData,
    beforeBreadcrumb: scrubBreadcrumb,
  });

  return true;
}

initSentryFromEnv();
