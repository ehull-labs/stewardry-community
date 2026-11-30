import { createHmac, timingSafeEqual } from 'crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AnyAbility } from '@casl/ability';
import { AppInstallation } from '../models/AppInstallation.model';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { AppEntitlementService } from './AppEntitlement.service';
import { abilityAllows } from '@/modules/Roles/Permission.guard';
import { RequiredPermission } from '@/modules/Roles/RequirePermission.decorator';
import { AbilitySubject } from '@/modules/Roles/Roles.types';

/**
 * What removing an installation needs (`DELETE marketplace/installations/:id`),
 * and so what a launch's `manage` reports. Kept equal to that route's
 * permission by a test.
 */
export const MANAGE_APPS_PERMISSION: RequiredPermission = {
  ability: 'Mutate',
  subject: AbilitySubject.Preferences,
};

/**
 * Signing a launch into an installed app.
 *
 * An app is a separate product on its own origin. When someone opens one from
 * here, the app needs to know which organisation they are working on, and needs
 * to know it in a way it can trust — otherwise anyone could open the app with
 * someone else's organisation in the query string.
 *
 * So the platform signs a short statement — this organisation, this
 * installation, of this app, until this moment — and the app verifies it with a
 * secret the two share. Every app holds the same secret, so the statement names
 * the app it is for: an app refuses one naming another, or a link signed for
 * one app could be replayed into another the organisation may not use. The
 * platform vouches; the app checks. A listing can also have the
 * statement name the user opening it, and say whether they may manage the
 * organisation's apps, each chosen per listing by an admin because an app that
 * verifies the shorter statement refuses the longer one.
 *
 * Deliberately no bearer token in the URL. A token in a query string is
 * written to browser history, sent in referrers, and logged by every proxy in
 * between. The app exchanges this signed statement for its own session instead,
 * which is a round trip the app owns and the platform never sees.
 *
 * Nothing here knows what any app does.
 */
@Injectable()
export class SignLaunchService {
  constructor(
    private readonly configService: ConfigService,
    private readonly tenancyContext: TenancyContext,

    @Inject(AppInstallation.name)
    private readonly appInstallationModel: typeof AppInstallation,

    private readonly appEntitlement: AppEntitlementService,
  ) {}

  /** How long a launch stays valid. Long enough to click, short enough to matter. */
  private static readonly TTL_SECONDS = 120;

  /**
   * Builds a signed launch URL for an installation of the current tenant.
   *
   * @param {number} installationId - The installation to launch.
   * @param {AnyAbility} [ability] - The launching person's role in this
   *   organisation, as AuthorizationGuard built it for the request. Only read
   *   when the listing says whether they may manage apps; without it they may
   *   not.
   * @returns {Promise<{ url: string; expiresAt: string }>} Where to send them.
   * @throws {NotFoundException} When the installation is not this tenant's, or
   *   the app publishes no interface to launch into.
   * @throws {ServiceError} APP_NOT_ENTITLED when the organisation may not use
   *   the app.
   */
  public async signLaunch(
    installationId: number,
    ability?: AnyAbility,
  ): Promise<{ url: string; expiresAt: string }> {
    const tenant = await this.tenancyContext.getTenant();
    const installation = await this.appInstallationModel
      .query()
      .findById(installationId)
      .where('tenantId', tenant.id)
      .withGraphFetched('app');

    if (!installation?.app?.launchUrl) {
      throw new NotFoundException(
        'That app is not installed here, or publishes no interface to open.',
      );
    }

    const secret = (
      this.configService.get<string>('MARKETPLACE_LAUNCH_SECRET') || ''
    ).trim();

    // Refused rather than falling back to another secret. Reusing the JWT
    // secret would mean a leak of one becomes a compromise of both, and the
    // two are trusted by different parties for different things.
    if (!secret) {
      throw new NotFoundException(
        'Launching installed apps is not configured on this deployment.',
      );
    }

    await this.appEntitlement.assertAllowed(
      tenant.organizationId,
      installation.app,
    );

    const expiresAt =
      Math.floor(Date.now() / 1000) + SignLaunchService.TTL_SECONDS;
    const params = new URLSearchParams({
      org: tenant.organizationId,
      inst: String(installation.id),
      exp: String(expiresAt),
      app: installation.app.slug,
    });

    const userId = installation.app.launchIncludesUser
      ? (await this.tenancyContext.getSystemUser()).id
      : undefined;

    if (userId !== undefined) {
      params.set('uid', String(userId));
    }

    // Decided as the guard on removing an installation decides, from the same
    // role: a personal key acts as its person, so it is their role here too.
    const manage: '0' | '1' | undefined = installation.app.launchIncludesManage
      ? ability && abilityAllows(ability, MANAGE_APPS_PERMISSION)
        ? '1'
        : '0'
      : undefined;

    if (manage !== undefined) {
      params.set('manage', manage);
    }
    params.set(
      'sig',
      SignLaunchService.sign(
        secret,
        tenant.organizationId,
        installation.id,
        expiresAt,
        installation.app.slug,
        userId,
        manage,
      ),
    );

    const url = new URL(installation.app.launchUrl);
    // Merged rather than replaced: a publisher's own query string is theirs.
    params.forEach((value, key) => url.searchParams.set(key, value));

    return {
      url: url.toString(),
      expiresAt: new Date(expiresAt * 1000).toISOString(),
    };
  }

  /**
   * The signature over the launch statement.
   *
   * The fields are joined with a separator that cannot appear in any of them,
   * so no two different statements can produce the same string to sign — an
   * organisation id ending in a digit and an installation starting with one
   * must not be confusable with their neighbours. With a user the statement
   * has a field more, so a uid can't be added to a link or stripped from one;
   * the same goes for `manage`, which follows the uid when both are present.
   * The app's slug always comes last.
   */
  public static sign(
    secret: string,
    organizationId: string,
    installationId: number,
    expiresAt: number,
    app: string,
    userId?: number,
    manage?: '0' | '1',
  ): string {
    const fields: Array<string | number> = [
      organizationId,
      installationId,
      expiresAt,
    ];
    if (userId !== undefined) {
      fields.push(userId);
    }
    if (manage !== undefined) {
      fields.push(manage);
    }
    const statement = [...fields, app].join('\n');
    return createHmac('sha256', secret).update(statement).digest('hex');
  }

  /**
   * Verifies a launch signature. Exposed for the tests, and for any first-party
   * app served from this codebase.
   */
  public static verify(
    secret: string,
    organizationId: string,
    installationId: number,
    expiresAt: number,
    app: string,
    signature: string,
    userId?: number,
    manage?: '0' | '1',
  ): boolean {
    const expected = SignLaunchService.sign(
      secret,
      organizationId,
      installationId,
      expiresAt,
      app,
      userId,
      manage,
    );
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature ?? '', 'utf8');
    // Length must match before comparing, and the comparison itself must not
    // return early on the first differing byte.
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
