import { BadRequestException, Injectable } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'crypto';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { PlanEntitlementsService } from '@/modules/PlanEntitlements/PlanEntitlements.service';
import { findUnknownScopes } from '@/common/types/Scopes';
import { AuthSecurityService } from '../security/AuthSecurity.service';
import { GenerateApiKey } from '../commands/GenerateApiKey.service';

/** The client every key minted here belongs to, for plan checks. */
export const DESKTOP_CLIENT = 'desktop';
/** How long a device key lasts, the same as a password sign-in's. */
export const DESKTOP_KEY_DAYS = 90;
const CODE_TYPE = 'desktop-sign-in';

/** What a sign-in code stands for until the desktop redeems it. */
interface DesktopCodePayload {
  tenantId: number;
  organizationId: string;
  scopes: string[];
  deviceName: string;
  redirectUri: string;
  codeChallenge: string;
}

export interface DesktopAuthorizeInput {
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  scopes: string[];
  deviceName: string;
}

export interface DesktopTokenInput {
  code: string;
  codeVerifier: string;
  redirectUri: string;
  /** The device's previous keys, revoked once the new one exists. */
  replacesKeyIds?: number[];
}

/**
 * The desktop app listens for the code on its own machine only: plain
 * http to a loopback address on an unprivileged port, as RFC 8252 (7.3)
 * has native apps do. Nothing else may receive a code.
 */
export const isLoopbackRedirect = (value: string): boolean => {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  const port = Number(url.port);
  return (
    url.protocol === 'http:' &&
    (url.hostname === '127.0.0.1' || url.hostname === '[::1]') &&
    Number.isInteger(port) &&
    port >= 1024 &&
    !url.username &&
    !url.password &&
    !url.search &&
    !url.hash
  );
};

/** PKCE S256: the verifier hashes to the challenge sent at the start. */
export const pkceMatches = (verifier: string, challenge: string): boolean => {
  const actual = Buffer.from(
    createHash('sha256').update(verifier).digest('base64url'),
  );
  const expected = Buffer.from(challenge);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

/**
 * The desktop app's browser sign-in, so a passkey (or anything else the
 * web sign-in takes) works on every platform without the app handling it.
 *
 * 1. The desktop opens `/desktop/authorize` in the browser with a loopback
 *    address and a PKCE challenge. The person signs in there and allows
 *    the device; the web app calls `authorize`, which issues a one-time
 *    code and sends the browser to the loopback address with it.
 * 2. The desktop calls `redeem` with the code and the PKCE verifier only it
 *    holds, and gets its device key — the same key a password sign-in mints.
 */
@Injectable()
export class DesktopSignInService {
  constructor(
    private readonly tenancy: TenancyContext,
    private readonly security: AuthSecurityService,
    private readonly apiKeys: GenerateApiKey,
    private readonly plans: PlanEntitlementsService,
  ) {}

  /** Issues the one-time code for the signed-in person and organisation. */
  async authorize(
    input: DesktopAuthorizeInput,
    context: any = {},
  ): Promise<{ code: string }> {
    if (!isLoopbackRedirect(input.redirectUri)) {
      throw new BadRequestException(
        'The desktop app signs in through an address on this computer ' +
          '(http://127.0.0.1 and a port). This sign-in link has another one, ' +
          'so it was not made by the desktop app.',
      );
    }
    if (
      input.codeChallengeMethod !== 'S256' ||
      !/^[A-Za-z0-9_-]{43}$/.test(input.codeChallenge)
    ) {
      throw new BadRequestException(
        'This sign-in link is incomplete. Start again from the desktop app.',
      );
    }
    const unknown = findUnknownScopes(input.scopes);
    if (unknown.length > 0 || input.scopes.length === 0) {
      throw new BadRequestException(
        unknown.length > 0
          ? `This Stewardry doesn't know the permissions ${unknown.join(', ')}. Update the desktop app, or leave those permissions unticked.`
          : 'The desktop app must ask for at least one permission.',
      );
    }
    const tenant = await this.tenancy.getTenant();
    const user = await this.tenancy.getSystemUser();
    await this.plans.assertClientAllowed(tenant.id, DESKTOP_CLIENT);

    const payload: DesktopCodePayload = {
      tenantId: tenant.id,
      organizationId: tenant.organizationId,
      scopes: [...new Set(input.scopes)],
      deviceName: input.deviceName.trim().slice(0, 100) || 'Desktop app',
      redirectUri: input.redirectUri,
      codeChallenge: input.codeChallenge,
    };
    return {
      code: await this.security.issueOneTimeCode(
        CODE_TYPE,
        user.id,
        payload,
        context,
      ),
    };
  }

  /**
   * Trades a code for the device key. The code is spent by the first
   * attempt, right or wrong, so it cannot be guessed at.
   */
  async redeem(
    input: DesktopTokenInput,
    context: any = {},
  ): Promise<{
    key: string;
    id: number;
    organizationId: string;
    scopes: string[];
  }> {
    const refused = new BadRequestException(
      'This sign-in has expired or was already used. Start again from ' +
        'the desktop app.',
    );
    let redeemed: { userId: number; payload: DesktopCodePayload };
    try {
      redeemed = await this.security.redeemOneTimeCode<DesktopCodePayload>(
        CODE_TYPE,
        input.code,
        context,
      );
    } catch (error) {
      if (error instanceof BadRequestException) throw refused;
      throw error;
    }
    const { userId, payload } = redeemed;
    if (
      payload.redirectUri !== input.redirectUri ||
      !pkceMatches(input.codeVerifier, payload.codeChallenge)
    ) {
      throw refused;
    }
    // The plan may have changed in the minutes since the browser step.
    await this.plans.assertClientAllowed(payload.tenantId, DESKTOP_CLIENT);

    const key = await this.apiKeys.generateFor(
      payload.tenantId,
      userId,
      payload.deviceName,
      {
        scopes: payload.scopes,
        client: DESKTOP_CLIENT,
        expiresAt: new Date(Date.now() + DESKTOP_KEY_DAYS * 86_400_000),
      },
    );
    await this.apiKeys.revokeClientKeys(
      payload.tenantId,
      userId,
      DESKTOP_CLIENT,
      (input.replacesKeyIds ?? []).filter((id) => id !== key.id),
    );
    return {
      key: key.key,
      id: key.id,
      organizationId: payload.organizationId,
      scopes: payload.scopes,
    };
  }
}
