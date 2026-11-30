import { Intent } from '@blueprintjs/core';
import React, { useCallback, useState } from 'react';
import intl from 'react-intl-universal';
import { ApiKeyUsageDialog } from './ApiKeyUsageDialog';
import { ActionsMenu, useApiKeysTableColumns } from './components';
import { RotatedKeyDialog } from './RotatedKeyDialog';
import { StaleKeysCallout } from './StaleKeysCallout';
import type { ApiKey } from './components';
import type { WithAlertActionsProps } from '@/containers/Alert/withAlertActions';
import type { WithDialogActionsProps } from '@/containers/Dialog/withDialogActions';
import { DataTable, TableSkeletonRows, AppToaster } from '@/components';
import { withAlertActions } from '@/containers/Alert/withAlertActions';
import { withDialogActions } from '@/containers/Dialog/withDialogActions';
import { useApiKeys, useRevokeApiKey, useRotateApiKey } from '@/hooks/query';
import { compose } from '@/utils';

type ApiKeysDataTableInnerProps = Pick<WithDialogActionsProps, 'openDialog'> &
  Pick<WithAlertActionsProps, 'openAlert'>;

interface RevokeApiKeyError {
  response?: { data?: { message?: string } };
}

/**
 * API Keys datatable.
 */
function ApiKeysDataTableInner({
  // #withDialogActions
  openDialog: _openDialog,

  // #withAlertActions
  openAlert: _openAlert,
}: ApiKeysDataTableInnerProps) {
  const { data: apiKeys, isLoading, isFetching } = useApiKeys();
  const { mutateAsync: revokeApiKey } = useRevokeApiKey();
  const { mutateAsync: rotateApiKey } = useRotateApiKey();

  // The successor key, held here for the same reason the generate dialog holds
  // its own: rotation returns the plaintext key once and never again.
  const [rotatedKey, setRotatedKey] = useState<string | null>(null);
  const [usageKey, setUsageKey] = useState<ApiKey | null>(null);

  // API Keys list columns.
  const columns = useApiKeysTableColumns();

  // Handle revoke API key action.
  const handleRevokeApiKey = useCallback(
    (apiKey: ApiKey) => {
      revokeApiKey(apiKey.id)
        .then(() => {
          AppToaster.show({
            message: intl.get('api_key.revoke_success'),
            intent: Intent.SUCCESS,
          });
        })
        .catch((error: RevokeApiKeyError) => {
          AppToaster.show({
            message:
              error?.response?.data?.message ||
              intl.get('something_went_wrong'),
            intent: Intent.DANGER,
          });
        });
    },
    [revokeApiKey],
  );

  // Handle rotate API key action.
  const handleRotateApiKey = useCallback(
    (apiKey: ApiKey) => {
      rotateApiKey({ id: apiKey.id })
        .then((response) => {
          setRotatedKey(response.key);
          AppToaster.show({
            message: intl.get('api_key.rotate_success', {
              date: new Date(
                response.previousKeyExpiresAt,
              ).toLocaleDateString(),
            }),
            intent: Intent.SUCCESS,
          });
        })
        .catch((error: RevokeApiKeyError) => {
          AppToaster.show({
            message:
              error?.response?.data?.message ||
              intl.get('something_went_wrong'),
            intent: Intent.DANGER,
          });
        });
    },
    [rotateApiKey],
  );

  return (
    <>
      <StaleKeysCallout apiKeys={apiKeys || []} />
      <ApiKeyUsageDialog apiKey={usageKey} onClose={() => setUsageKey(null)} />
      <RotatedKeyDialog
        apiKey={rotatedKey}
        onClose={() => setRotatedKey(null)}
      />
      <DataTable
        columns={columns}
        data={apiKeys || []}
        loading={isLoading}
        headerLoading={isLoading}
        progressBarLoading={isFetching}
        TableLoadingRenderer={TableSkeletonRows}
        noInitialFetch={true}
        ContextMenu={ActionsMenu}
        payload={{
          onRevoke: handleRevokeApiKey,
          onRotate: handleRotateApiKey,
          onViewUsage: setUsageKey,
        }}
      />
    </>
  );
}

export const ApiKeysDataTable = compose(
  withDialogActions,
  withAlertActions,
)(ApiKeysDataTableInner);
