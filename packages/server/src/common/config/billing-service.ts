import { registerAs } from '@nestjs/config';
import { configured } from './configured';

/**
 * The connection to an external billing service. Every value is optional and
 * none has a default: with nothing set, no events are sent and the
 * billing-service routes refuse every call, so an instance without billing
 * behaves exactly as before.
 *
 * - `url` is where signed system events are posted. Events go out only when
 *   both `url` and `signingSecret` are set.
 * - `token` authenticates the billing service's calls in, as
 *   `Authorization: Bearer <token>`. It must not start with `bc_`, which marks
 *   an API key.
 * - `signingSecret` signs outbound events and entitlement checks. Kept apart
 *   from `token`, so the credential the service calls in with can't forge
 *   events and vice versa.
 * - `entitlementsUrl` is where the core asks whether an organisation may use
 *   an app. Checks run only when both it and `signingSecret` are set.
 * - `launchUrl` is where a signed-in person is sent to manage billing, and
 *   `launchSecret` signs that launch. Launches are available only with both.
 *   App launches sign the same shape, so a secret equal to
 *   `MARKETPLACE_LAUNCH_SECRET` counts as unset: an app holding it could
 *   otherwise turn its own launch into a billing login.
 */
export default registerAs('billingService', () => {
  const launchUrl = configured(process.env.BILLING_SERVICE_LAUNCH_URL);
  const secret = configured(process.env.BILLING_LAUNCH_SECRET);
  const appLaunchSecret = configured(process.env.MARKETPLACE_LAUNCH_SECRET);
  const launchSecret = secret === appLaunchSecret ? undefined : secret;

  return {
    url: configured(process.env.BILLING_SERVICE_URL),
    token: configured(process.env.BILLING_SERVICE_TOKEN),
    signingSecret: configured(process.env.BILLING_SERVICE_SIGNING_SECRET),
    entitlementsUrl: configured(process.env.BILLING_SERVICE_ENTITLEMENTS_URL),
    launchUrl,
    launchSecret,
    launchAvailable: Boolean(launchUrl && launchSecret),
  };
});
