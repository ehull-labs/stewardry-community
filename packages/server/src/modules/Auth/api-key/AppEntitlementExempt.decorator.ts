import { SetMetadata } from '@nestjs/common';

export const APP_ENTITLEMENT_EXEMPT_KEY = 'appEntitlementExempt';

/** Set on the request's CLS by `ApiKeyAuthGuard` when the route is exempt. */
export const CLS_APP_ENTITLEMENT_EXEMPT = 'appEntitlementExempt';

/**
 * Lets an installed app's key call this route even when the organisation's
 * plan does not cover the app, and says why.
 *
 * Every other request an app's key makes is refused the moment the plan
 * stops covering the app, so an app nobody pays for stops working at once.
 * A few routes are worth keeping open regardless because they touch none of
 * the organisation's data, such as an app reporting which build it runs:
 * the Apps page then shows the version of an app that is installed but not
 * paid for, and the report is a cheap sign the app works again once it is.
 *
 * The key must still be valid and its installation still active; only the
 * plan check is skipped. Handler only, never a controller, so each exemption
 * is a visible decision next to the route it covers.
 * @param reason - Why an unpaid app may call this route.
 */
export const AppEntitlementExempt = (reason: string) =>
  SetMetadata(APP_ENTITLEMENT_EXEMPT_KEY, reason);
