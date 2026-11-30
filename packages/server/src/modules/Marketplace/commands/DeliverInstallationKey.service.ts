import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { createHmac } from 'crypto';
import { assertSafeWebhookUrl } from '@/modules/Webhooks/utils';
import { AppInstallation } from '../models/AppInstallation.model';
import { MarketplaceApp } from '../models/MarketplaceApp.model';
import { AppSource } from '../Marketplace.types';

/**
 * Refuses an install URL the platform must not post credentials to: anything
 * resolving inside our own network, unless the host is explicitly allowed for
 * a first-party app that runs next to the platform. Those still need https
 * outside development.
 * @param {string} installUrl
 * @param {string[]} allowedHosts - Lower-case hostnames from MARKETPLACE_INSTALL_URL_ALLOWED_HOSTS.
 */
export async function assertSafeInstallUrl(
  installUrl: string,
  allowedHosts: string[],
): Promise<void> {
  let parsed: URL;
  try {
    parsed = new URL(installUrl);
  } catch {
    throw new Error('The install url is not a valid url.');
  }
  if (allowedHosts.includes(parsed.hostname.toLowerCase())) {
    const plainHttpAllowed =
      parsed.protocol === 'http:' && process.env.NODE_ENV !== 'production';
    if (parsed.protocol !== 'https:' && !plainHttpAllowed) {
      throw new Error('The install url must use https.');
    }
    return;
  }
  try {
    await assertSafeWebhookUrl(installUrl);
  } catch (error) {
    // The same rules as webhook targets, told in terms of an install url.
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(message.replace(/webhook target( url)?/g, 'install url'));
  }
}

export function installUrlAllowedHosts(raw: string | undefined): string[] {
  return (raw || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

/** Long enough for a slow app to answer, short enough not to hold an install. */
const DELIVERY_TIMEOUT_MS = 10_000;

export type InstallationEvent = 'installation.key' | 'installation.removed';

export interface DeliveryResult {
  delivered: boolean;
  /** Why it wasn't, in words an operator can act on. */
  reason?: string;
}

/**
 * Hands an installation's API key to the app it belongs to, and tells the app
 * when an installation goes.
 *
 * An app that serves many organisations needs one key per organisation; the
 * platform mints exactly that at install, but until now its plaintext only
 * ever reached the installer's screen. Each delivery is a POST to the app's
 * declared install URL, signed the way webhook deliveries are
 * (`HMAC-SHA256("<timestamp>.<raw body>")`, `X-Bigcapital-Signature:
 * sha256=…`), with the marketplace launch secret the app already holds to
 * verify launches. The key is never written anywhere on the way: not to a
 * delivery log, not to the webhook tables.
 *
 * Delivery is best-effort by design. An install never fails because the app
 * was down; the installer still sees the key, and
 * `POST /marketplace/installations/:id/deliver-key` sends a fresh one later.
 */
@Injectable()
export class DeliverInstallationKeyService {
  private readonly logger = new Logger(DeliverInstallationKeyService.name);

  constructor(
    private readonly configService: ConfigService,
    @Inject(AppInstallation.name)
    private readonly appInstallationModel: typeof AppInstallation,
  ) {}

  private secret(): string {
    return (
      this.configService.get<string>('MARKETPLACE_LAUNCH_SECRET') || ''
    ).trim();
  }

  /**
   * Hosts allowed to sit on a private network, for first-party apps that run
   * next to the platform. Everything else must resolve to a public address,
   * exactly as webhook targets must.
   */
  private allowedHosts(): string[] {
    return installUrlAllowedHosts(
      this.configService.get<string>('MARKETPLACE_INSTALL_URL_ALLOWED_HOSTS'),
    );
  }

  /**
   * The allowed hosts for one app. A listing from the verified app list is
   * trusted for its own install url's host, so first-party apps listed there
   * need no MARKETPLACE_INSTALL_URL_ALLOWED_HOSTS entry. https is still
   * required in production.
   */
  private allowedHostsFor(app: MarketplaceApp): string[] {
    const hosts = this.allowedHosts();
    if (app.source !== AppSource.AppList || !app.installUrl) return hosts;
    try {
      return [...hosts, new URL(app.installUrl).hostname.toLowerCase()];
    } catch {
      return hosts;
    }
  }

  /** The signature an app checks: hex HMAC-SHA256 of `<timestamp>.<raw body>`. */
  public static sign(
    secret: string,
    timestamp: number,
    rawBody: string,
  ): string {
    return createHmac('sha256', secret)
      .update(`${timestamp}.${rawBody}`)
      .digest('hex');
  }

  private async post(
    app: MarketplaceApp,
    event: InstallationEvent,
    organizationId: string,
    payload: Record<string, unknown>,
  ): Promise<DeliveryResult> {
    if (!app.installUrl) {
      return { delivered: false, reason: 'The app declares no install url.' };
    }
    const secret = this.secret();
    if (!secret) {
      return {
        delivered: false,
        reason:
          'MARKETPLACE_LAUNCH_SECRET is not configured, so the delivery cannot be signed.',
      };
    }
    try {
      // Checked again at delivery: DNS can change after review.
      await assertSafeInstallUrl(app.installUrl, this.allowedHostsFor(app));
    } catch (error) {
      return {
        delivered: false,
        reason: error instanceof Error ? error.message : String(error),
      };
    }
    const timestamp = Math.floor(Date.now() / 1000);
    const rawBody = JSON.stringify({ event, ...payload });
    try {
      const response = await axios.post(app.installUrl, rawBody, {
        headers: {
          'Content-Type': 'application/json',
          'X-Bigcapital-Event': event,
          'X-Bigcapital-Organization': organizationId,
          'X-Bigcapital-Timestamp': String(timestamp),
          'X-Bigcapital-Signature': `sha256=${DeliverInstallationKeyService.sign(secret, timestamp, rawBody)}`,
        },
        timeout: DELIVERY_TIMEOUT_MS,
        // A redirect would carry a credential somewhere nobody reviewed.
        maxRedirects: 0,
        validateStatus: () => true,
      });
      if (response.status >= 200 && response.status < 300) {
        return { delivered: true };
      }
      return {
        delivered: false,
        reason: `The app answered HTTP ${response.status}.`,
      };
    } catch (error) {
      return {
        delivered: false,
        reason: `The app could not be reached: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }

  private async withAppAndTenant(
    installationId: number,
  ): Promise<AppInstallation | undefined> {
    return this.appInstallationModel
      .query()
      .findById(installationId)
      .withGraphFetched('[app, tenant]');
  }

  /** Sends a freshly minted key to the app. */
  public async deliverKey(
    installationId: number,
    apiKey: { id: number; key: string },
    scopes: string[],
  ): Promise<DeliveryResult> {
    const installation = await this.withAppAndTenant(installationId);
    const app = installation?.app as MarketplaceApp | undefined;
    const organizationId = (installation as any)?.tenant?.organizationId as
      | string
      | undefined;
    if (!installation || !app || !organizationId) {
      return {
        delivered: false,
        reason: 'The installation could not be found.',
      };
    }
    const result = await this.post(app, 'installation.key', organizationId, {
      installation_id: installation.id,
      organization_id: organizationId,
      app: app.slug,
      api_key: apiKey.key,
      api_key_id: apiKey.id,
      scopes,
      issued_at: new Date().toISOString(),
    });
    if (!result.delivered && app.installUrl) {
      this.logger.warn(
        `installation ${installation.id} (${app.slug}): key not delivered: ${result.reason}`,
      );
    }
    return result;
  }

  /** Tells the app an installation is gone, so it drops the key. Never throws. */
  public async notifyRemoved(installationId: number): Promise<DeliveryResult> {
    try {
      const installation = await this.withAppAndTenant(installationId);
      const app = installation?.app as MarketplaceApp | undefined;
      const organizationId = (installation as any)?.tenant?.organizationId as
        | string
        | undefined;
      if (!installation || !app || !organizationId || !app.installUrl) {
        return { delivered: false, reason: 'Nothing to notify.' };
      }
      return await this.post(app, 'installation.removed', organizationId, {
        installation_id: installation.id,
        organization_id: organizationId,
        app: app.slug,
        removed_at: new Date().toISOString(),
      });
    } catch (error) {
      return {
        delivered: false,
        reason: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
