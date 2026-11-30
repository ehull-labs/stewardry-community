import { createHmac } from 'crypto';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { configured } from '@/common/config/configured';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';

/**
 * Signing a launch into the billing service.
 *
 * The billing service is a separate product on its own origin. The core signs
 * a short statement (this organisation, this user, until this moment) and the
 * billing service verifies it with a secret the two share, then starts its own
 * session. See BILLING_SERVICE.md for the format it checks.
 */
@Injectable()
export class SignBillingLaunchService {
  private readonly logger = new Logger(SignBillingLaunchService.name);

  /** How long a launch stays valid. Long enough to click, short enough to matter. */
  private static readonly TTL_SECONDS = 120;

  constructor(
    private readonly configService: ConfigService,
    private readonly tenancyContext: TenancyContext,
  ) {
    // The config drops a secret shared with app launches, which would
    // otherwise look like a missing button with no explanation.
    if (
      configured(process.env.BILLING_LAUNCH_SECRET) &&
      !this.configService.get<string>('billingService.launchSecret')
    ) {
      this.logger.warn(
        'BILLING_LAUNCH_SECRET equals MARKETPLACE_LAUNCH_SECRET, so billing ' +
          'launches are off. Give it a value of its own.',
      );
    }
  }

  /**
   * Builds a signed billing launch for the current user and organisation.
   *
   * @returns {Promise<{ url: string; expiresAt: string }>} Where to send them.
   * @throws {NotFoundException} When no billing launch is configured.
   */
  public async signLaunch(): Promise<{ url: string; expiresAt: string }> {
    const launchUrl = this.configService.get<string>(
      'billingService.launchUrl',
    );
    const secret = this.configService.get<string>(
      'billingService.launchSecret',
    );

    if (!launchUrl || !secret) {
      throw new NotFoundException(
        'A billing service is not configured on this deployment.',
      );
    }
    const { organizationId, userId } =
      await this.tenancyContext.getTenantJobPayload();

    const expiresAt =
      Math.floor(Date.now() / 1000) + SignBillingLaunchService.TTL_SECONDS;
    const org = String(organizationId);
    const user = String(userId);
    const exp = String(expiresAt);

    const url = new URL(launchUrl);
    url.searchParams.set('org', org);
    url.searchParams.set('user', user);
    url.searchParams.set('exp', exp);
    url.searchParams.set(
      'sig',
      SignBillingLaunchService.sign(secret, org, user, exp),
    );
    return {
      url: url.toString(),
      expiresAt: new Date(expiresAt * 1000).toISOString(),
    };
  }

  /**
   * The lowercase hex signature over `org\nuser\nexp`. A value holding the
   * separator could pass one statement off as another, so none may.
   */
  public static sign(
    secret: string,
    org: string,
    user: string,
    exp: string,
  ): string {
    const fields = [org, user, exp];

    if (fields.some((field) => field.includes('\n'))) {
      throw new Error('A billing launch field may not hold a newline.');
    }
    return createHmac('sha256', secret).update(fields.join('\n')).digest('hex');
  }
}
