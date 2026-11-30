import axios from 'axios';
import { HttpStatus, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { billingSignatureHeaders } from '@/modules/BillingService/BillingSignature';
import { ServiceError } from '@/modules/Items/ServiceError';
import { CacheInvalidationBus } from '@/modules/CacheInvalidation/CacheInvalidationBus.service';
import { MarketplaceApp } from '../models/MarketplaceApp.model';
import {
  APP_ENTITLEMENT_CACHE_TTL_MS,
  APP_ENTITLEMENT_STALE_LIMIT_MS,
  APP_ENTITLEMENT_TIMEOUT_MS,
  ERRORS,
} from '../constants';

/** The bus topic an organisation's app answers are forgotten on. */
export const APP_ENTITLEMENTS_TOPIC = 'app-entitlements';

interface CachedAnswer {
  allowed: boolean;
  fetchedAt: number;
}

/**
 * Whether an organisation may use an app, as the billing service sees it.
 *
 * Answers are kept for a minute, and kept past that as the last known answer
 * for when the billing service can't be reached, for up to a day, so a short
 * outage there doesn't lock anyone out of an app they had. With no answer, or
 * only one older than that, the app's own `requiresEntitlement` flag decides:
 * a flagged app is refused. The cache is per process and starts empty, so a
 * restart during an outage refuses flagged apps rather than allowing them.
 *
 * With no billing service configured, every app is allowed. See
 * BillingService/BILLING_SERVICE.md for the call.
 */
@Injectable()
export class AppEntitlementService {
  private readonly logger = new Logger(AppEntitlementService.name);
  private readonly answers = new Map<string, CachedAnswer>();

  constructor(
    private readonly configService: ConfigService,
    @Optional() private readonly bus?: CacheInvalidationBus,
  ) {
    this.bus?.on(APP_ENTITLEMENTS_TOPIC, (organizationId) =>
      this.forgetLocally(organizationId),
    );
    const url = this.configService.get<string>('billingService.url');

    // Checks are skipped without both, which would otherwise pass unnoticed on
    // an instance that is meant to be enforcing them.
    if (url && !this.connection()) {
      this.logger.warn(
        'A billing service is configured without an entitlements url and ' +
          'signing secret, so every app is allowed.',
      );
    }
  }

  /**
   * @param {string} organizationId - The organisation's public id.
   * @param app - The app being installed or launched.
   * @throws {ServiceError} APP_NOT_ENTITLED when the organisation may not use it.
   */
  public async assertAllowed(
    organizationId: string,
    app: Pick<MarketplaceApp, 'slug' | 'requiresEntitlement'>,
  ): Promise<void> {
    if (!(await this.isAllowed(organizationId, app))) {
      throw new ServiceError(
        ERRORS.APP_NOT_ENTITLED,
        "This organisation's plan doesn't include this app.",
        { app: app.slug },
        HttpStatus.FORBIDDEN,
      );
    }
  }

  /**
   * Forgets every answer about an organisation, in every process, after
   * something that may change them, such as a new plan record.
   */
  public forgetOrganization(organizationId: string): void {
    this.forgetLocally(organizationId);
    this.bus?.publish(APP_ENTITLEMENTS_TOPIC, organizationId);
  }

  private forgetLocally(organizationId: string): void {
    const prefix = `${organizationId}\n`;
    for (const key of this.answers.keys()) {
      if (key.startsWith(prefix)) {
        this.answers.delete(key);
      }
    }
  }

  /** The same decision as `assertAllowed`, as a boolean. */
  public async isAllowed(
    organizationId: string,
    app: Pick<MarketplaceApp, 'slug' | 'requiresEntitlement'>,
  ): Promise<boolean> {
    const connection = this.connection();

    if (!connection) {
      return true;
    }
    const key = `${organizationId}\n${app.slug}`;
    const cached = this.answers.get(key);

    if (
      cached &&
      Date.now() - cached.fetchedAt < APP_ENTITLEMENT_CACHE_TTL_MS
    ) {
      return cached.allowed;
    }
    try {
      const allowed = await this.ask(connection, organizationId, app.slug);
      this.answers.set(key, { allowed, fetchedAt: Date.now() });
      return allowed;
    } catch (error) {
      this.logger.warn(
        `Could not check app ${app.slug} for organisation ${organizationId}: ${error.message}`,
      );
      const usable =
        cached &&
        Date.now() - cached.fetchedAt < APP_ENTITLEMENT_STALE_LIMIT_MS;
      return usable ? cached.allowed : !app.requiresEntitlement;
    }
  }

  private connection(): { url: string; secret: string } | null {
    const url = this.configService.get<string>(
      'billingService.entitlementsUrl',
    );
    const secret = this.configService.get<string>(
      'billingService.signingSecret',
    );
    return url && secret ? { url, secret } : null;
  }

  /**
   * Asks the billing service. Throws on anything but a clear yes or no.
   */
  private async ask(
    { url, secret }: { url: string; secret: string },
    organizationId: string,
    slug: string,
  ): Promise<boolean> {
    const response = await axios.get(url, {
      params: { org: organizationId, app: slug },
      headers: billingSignatureHeaders(
        secret,
        organizationId,
        `${organizationId}\n${slug}`,
      ),
      timeout: APP_ENTITLEMENT_TIMEOUT_MS,
      maxRedirects: 0,
      validateStatus: () => true,
    });
    if (response.status !== 200) {
      throw new Error(`the billing service answered ${response.status}`);
    }
    if (typeof response.data?.allowed !== 'boolean') {
      throw new Error('the billing service gave no clear answer');
    }
    return response.data.allowed;
  }
}
