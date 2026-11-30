import { Intent } from '@blueprintjs/core';
import React from 'react';
import intl from 'react-intl-universal';
import type { PlanRefusal } from './planRefusal';
import { AppToaster } from '@/components';
import { useLaunchBilling } from '@/hooks/query/billing';
import { useCurrentOrganization } from '@/hooks/query/organization';
import { useGlobalErrors, useSetGlobalErrors } from '@/hooks/state';

const TOAST_KEY = 'plan-refusal';
/** Long enough to read the message and reach the button. */
const TOAST_TIMEOUT_MS = 15_000;

/**
 * Tells the user their plan refused something and, when the deployment has a
 * billing service, offers the way there. Stays mounted so the launch can finish
 * after the toast has closed; the redirect is in this tab because popup
 * blockers reject a new one opened after an async request.
 */
export function PlanRefusalToast() {
  const { globalErrors } = useGlobalErrors();
  const setGlobalErrors = useSetGlobalErrors();
  const planRefusal = globalErrors.planRefusal as PlanRefusal | undefined;

  // Off until needed: this is mounted on the sign-in pages too.
  const { data: organization } = useCurrentOrganization({
    enabled: Boolean(planRefusal),
  });
  // Until the SDK types are next generated from the server.
  const billingAvailable = Boolean(
    (organization as { billingLaunchAvailable?: boolean } | undefined)
      ?.billingLaunchAvailable,
  );
  const { mutate: launchBilling } = useLaunchBilling();

  React.useEffect(() => {
    if (!planRefusal) return;

    AppToaster.show(
      {
        message: intl.get(planRefusal.messageKey, planRefusal.messageParams),
        intent: Intent.DANGER,
        timeout: TOAST_TIMEOUT_MS,
        action: billingAvailable
          ? {
              text: intl.get('plan_refusal.billing_action'),
              onClick: () =>
                launchBilling(undefined, {
                  onSuccess: ({ url }) => window.location.assign(url),
                  onError: () => {
                    AppToaster.show({
                      message: intl.get('something_went_wrong'),
                      intent: Intent.DANGER,
                    });
                  },
                }),
            }
          : undefined,
        onDismiss: () => setGlobalErrors({ planRefusal: false }),
      },
      TOAST_KEY,
    );
  }, [planRefusal, billingAvailable, launchBilling, setGlobalErrors]);

  return null;
}
