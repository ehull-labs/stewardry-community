import { Classes, Dialog, HTMLTable, Intent, Tag } from '@blueprintjs/core';
import React from 'react';
import intl from 'react-intl-universal';
import styled from 'styled-components';
import type { ApiKey } from './components';
import { useApiKeyUsage } from '@/hooks/query';

interface ApiKeyUsageDialogProps {
  apiKey: ApiKey | null;
  onClose: () => void;
}

/**
 * Colours the status so a wall of 200s does not hide the one 403 in it.
 * @param {number} status - The response status.
 * @returns {Intent}
 */
function statusIntent(status: number): Intent {
  if (status >= 500) {
    return Intent.DANGER;
  }
  if (status === 401 || status === 403) {
    // The interesting one while the scope gate is tightening: an integration
    // reaching for something it was not granted.
    return Intent.WARNING;
  }
  if (status >= 400) {
    return Intent.NONE;
  }
  return Intent.SUCCESS;
}

/**
 * Recent calls made with one API key.
 *
 * `lastUsedAt` answers "is this key still in use"; this answers "in use for
 * what", which is the question you actually have when deciding whether a key
 * can be narrowed or retired.
 */
export function ApiKeyUsageDialog({
  apiKey,
  onClose,
}: ApiKeyUsageDialogProps): React.ReactElement {
  const { data: usage, isLoading } = useApiKeyUsage(apiKey?.id ?? null);

  return (
    <Dialog
      title={intl.get('api_key.usage_title', {
        name: apiKey?.name || intl.get('api_key.unnamed'),
      })}
      isOpen={!!apiKey}
      onClose={onClose}
      style={{ width: 640 }}
    >
      <div className={Classes.DIALOG_BODY}>
        {isLoading ? (
          <p className={Classes.TEXT_MUTED}>{intl.get('loading')}</p>
        ) : !usage || usage.length === 0 ? (
          <p className={Classes.TEXT_MUTED}>
            {intl.get('api_key.usage_empty')}
          </p>
        ) : (
          <UsageScroll>
            <HTMLTable compact={true} striped={true} style={{ width: '100%' }}>
              <thead>
                <tr>
                  <th>{intl.get('api_key.usage_when')}</th>
                  <th>{intl.get('api_key.usage_call')}</th>
                  <th>{intl.get('api_key.usage_status')}</th>
                </tr>
              </thead>
              <tbody>
                {usage.map((entry, index) => (
                  <tr key={`${entry.at}-${index}`}>
                    <td>{new Date(entry.at).toLocaleString()}</td>
                    <td>
                      <code>
                        {entry.method} {entry.route}
                      </code>
                    </td>
                    <td>
                      <Tag minimal={true} intent={statusIntent(entry.status)}>
                        {entry.status}
                      </Tag>
                    </td>
                  </tr>
                ))}
              </tbody>
            </HTMLTable>
          </UsageScroll>
        )}
      </div>
    </Dialog>
  );
}

const UsageScroll = styled.div`
  max-height: 420px;
  overflow-y: auto;
`;
