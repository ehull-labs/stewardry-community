import { Intent } from '@blueprintjs/core';
import React from 'react';
import intl from 'react-intl-universal';
import { AppToaster } from '@/components';
import { useLaunchInstalledApp } from '@/hooks/query/marketplace';
import { planRefusalFromError } from '@/containers/GlobalErrors/planRefusal';

/**
 * Opens an installed marketplace app through the platform-owned launch
 * endpoint. The redirect happens in the current tab because popup blockers can
 * reject a new tab after the async signing request returns.
 */
export function useOpenInstalledApp() {
  const { mutate, isPending } = useLaunchInstalledApp();

  const openInstalledApp = React.useCallback(
    (installationId: number) => {
      mutate(installationId, {
        onSuccess: ({ url }) => window.location.assign(url),
        onError: (error) => {
          // A plan refusal already has its own toast, with the way to fix it.
          const data = (error as { response?: { data?: unknown } })?.response
            ?.data;
          if (planRefusalFromError(data)) return;
          AppToaster.show({
            message: intl.get('something_went_wrong'),
            intent: Intent.DANGER,
          });
        },
      });
    },
    [mutate],
  );

  return {
    openInstalledApp,
    isOpening: isPending,
  };
}
