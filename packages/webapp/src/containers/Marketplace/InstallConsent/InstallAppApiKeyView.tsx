import {
  Button,
  Callout,
  Classes,
  FormGroup,
  InputGroup,
  Intent,
  Position,
  Tooltip,
} from '@blueprintjs/core';
import React from 'react';
import intl from 'react-intl-universal';
import { AppToaster, DialogFooterActions } from '@/components';
import { useClipboard } from '@/hooks/utils/useClipboard';

interface InstallAppApiKeyViewProps {
  appName: string;
  apiKey: string;
  onDone: () => void;
}

/**
 * Shows the key the app needs to talk to the organization. The key is only
 * available at this moment and cannot be retrieved again afterwards.
 * @returns {JSX.Element}
 */
export function InstallAppApiKeyView({
  appName,
  apiKey,
  onDone,
}: InstallAppApiKeyViewProps) {
  const clipboard = useClipboard();

  // Handle the copy key button click.
  const handleCopy = () => {
    if (!apiKey) {
      return;
    }
    clipboard.copy(apiKey);

    AppToaster.show({
      message: intl.get('marketplace.install.key_copied'),
      intent: Intent.SUCCESS,
    });
  };

  return (
    <>
      <div className={Classes.DIALOG_BODY}>
        <Callout
          intent={Intent.WARNING}
          title={intl.get('marketplace.install.key_warning_title')}
        >
          {intl.get('marketplace.install.key_warning', { app: appName })}
        </Callout>

        <FormGroup
          label={intl.get('marketplace.install.key_label')}
          style={{ marginTop: 16 }}
        >
          <InputGroup
            value={apiKey}
            readOnly={true}
            fill={true}
            data-testId={'install-app-api-key'}
            rightElement={
              <Tooltip
                content={intl.get('marketplace.install.copy_to_clipboard')}
                position={Position.TOP}
              >
                <Button
                  minimal={true}
                  icon={'clipboard'}
                  onClick={handleCopy}
                  data-testId={'install-app-copy-key'}
                />
              </Tooltip>
            }
          />
        </FormGroup>
      </div>

      <div className={Classes.DIALOG_FOOTER}>
        <DialogFooterActions>
          <Button
            intent={Intent.PRIMARY}
            onClick={onDone}
            data-testId={'install-app-done'}
          >
            {intl.get('marketplace.install.done')}
          </Button>
        </DialogFooterActions>
      </div>
    </>
  );
}
