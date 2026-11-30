import { Alert, Intent } from '@blueprintjs/core';
import React from 'react';
import intl from 'react-intl-universal';
import { AppToaster } from '@/components';
import {
  withAlertActions,
  WithAlertActionsProps,
} from '@/containers/Alert/withAlertActions';
import {
  withAlertStoreConnect,
  WithAlertStoreConnectProps,
} from '@/containers/Alert/withAlertStoreConnect';
import { useUninstallMarketplaceApp } from '@/hooks/query/marketplace';
import { compose } from '@/utils';

interface UninstallAppAlertInnerProps
  extends Pick<WithAlertStoreConnectProps, 'isOpen'>,
    Pick<WithAlertActionsProps, 'closeAlert'> {
  name: string;
  payload: { installationId: number; appName?: string };
}

/**
 * Confirmation shown before an app is removed from the organization.
 * @returns {JSX.Element}
 */
function UninstallAppAlertInner({
  name,
  isOpen,
  payload: { installationId, appName },
  closeAlert,
}: UninstallAppAlertInnerProps) {
  const { mutateAsync: uninstallApp, isPending } = useUninstallMarketplaceApp();

  // Handle cancel the remove app alert.
  const handleCancelUninstall = () => {
    closeAlert(name);
  };
  // Handle confirm removing the app.
  const handleConfirmUninstall = () => {
    uninstallApp(installationId)
      .then(() => {
        AppToaster.show({
          message: intl.get('marketplace.uninstall.success', {
            app: appName || intl.get('marketplace.the_app'),
          }),
          intent: Intent.SUCCESS,
        });
      })
      .catch(() => {
        AppToaster.show({
          message: intl.get('something_went_wrong'),
          intent: Intent.DANGER,
        });
      })
      .finally(() => {
        closeAlert(name);
      });
  };

  return (
    <Alert
      cancelButtonText={intl.get('cancel')}
      confirmButtonText={intl.get('marketplace.uninstall.confirm')}
      icon="trash"
      intent={Intent.DANGER}
      isOpen={isOpen}
      onCancel={handleCancelUninstall}
      onConfirm={handleConfirmUninstall}
      loading={isPending}
    >
      <p>
        {intl.get('marketplace.uninstall.message', {
          app: appName || intl.get('marketplace.this_app'),
        })}
      </p>

      <p>{intl.get('marketplace.uninstall.question')}</p>
    </Alert>
  );
}

export const UninstallAppAlert = compose(
  withAlertStoreConnect(),
  withAlertActions,
)(UninstallAppAlertInner);
