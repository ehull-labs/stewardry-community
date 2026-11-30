import { Button, Callout, Intent, Spinner } from '@blueprintjs/core';
import { useCallback, useEffect, useRef } from 'react';
import {
  withDashboardActions,
  type WithDashboardActionsProps,
} from '@/containers/Dashboard/withDashboardActions';
import { useLaunchBilling } from '@/hooks/query/billing';
import { useCurrentOrganization } from '@/hooks/query/organization';
import { compose } from '@/utils';

const TITLE = 'Plans & billing';

/**
 * Opens the billing service for the current organisation. The core has no
 * billing screens of its own: this signs a launch and leaves for it, in the
 * same tab as the plan-refusal toast does.
 */
function BillingPreferencesInner({
  changePreferencesPageTitle,
}: WithDashboardActionsProps) {
  const { data: organization, isLoading } = useCurrentOrganization();
  const { mutate: launch, isError, isPending } = useLaunchBilling();
  const available = Boolean(
    // Until the SDK types are next generated from the server.
    (organization as { billingLaunchAvailable?: boolean } | undefined)
      ?.billingLaunchAvailable,
  );
  // A signed launch lasts two minutes, so ask once per visit, not per render.
  const asked = useRef(false);

  const open = useCallback(
    () =>
      launch(undefined, {
        onSuccess: ({ url }) => window.location.assign(url),
      }),
    [launch],
  );

  useEffect(() => {
    changePreferencesPageTitle(TITLE);
  }, [changePreferencesPageTitle]);

  useEffect(() => {
    if (!available || asked.current) return;
    asked.current = true;
    open();
  }, [available, open]);

  if (isLoading) return <Spinner size={30} />;

  if (!available) {
    return (
      <Callout intent={Intent.NONE} title="Billing isn't set up here">
        This installation has no billing service, so every company has every
        feature.
      </Callout>
    );
  }

  if (isError) {
    return (
      <Callout intent={Intent.DANGER} title="We couldn't open billing">
        <p>Something went wrong on our side. Please try again.</p>
        <Button intent={Intent.PRIMARY} loading={isPending} onClick={open}>
          Try again
        </Button>
      </Callout>
    );
  }

  return (
    <div role="status">
      <Spinner size={30} />
      <p>Opening {TITLE}&hellip;</p>
    </div>
  );
}

export const BillingPreferences = compose(withDashboardActions)(
  BillingPreferencesInner,
);
