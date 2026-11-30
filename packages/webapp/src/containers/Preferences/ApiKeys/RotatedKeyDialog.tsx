import {
  Button,
  Classes,
  Dialog,
  FormGroup,
  InputGroup,
  Intent,
  Position,
  Tooltip,
} from '@blueprintjs/core';
import React from 'react';
import intl from 'react-intl-universal';
import { AppToaster, Icon, Alert as AlertBase } from '@/components';
import { useClipboard } from '@/hooks/utils/useClipboard';

// Alert component is `@ts-nocheck`; widen to accept the props used here.
const Alert = AlertBase as unknown as React.FC<{
  intent?: string;
  children?: React.ReactNode;
}>;

interface RotatedKeyDialogProps {
  apiKey: string | null;
  onClose: () => void;
}

/**
 * Shows the successor key produced by a rotation.
 *
 * Rotation returns the plaintext key exactly once, the same as generation, so
 * it gets the same treatment: an explicit dismissal, and no outside-click
 * escape that would discard a credential the server cannot reissue.
 */
export function RotatedKeyDialog({
  apiKey,
  onClose,
}: RotatedKeyDialogProps): React.ReactElement {
  const clipboard = useClipboard();

  const handleCopy = () => {
    if (!apiKey) {
      return;
    }
    clipboard.copy(apiKey);
    AppToaster.show({
      message: intl.get('api_key.copied_to_clipboard'),
      intent: Intent.SUCCESS,
    });
  };

  return (
    <Dialog
      title={intl.get('api_key.rotated_title')}
      isOpen={!!apiKey}
      onClose={onClose}
      canEscapeKeyClose={true}
      canOutsideClickClose={false}
    >
      <div className={Classes.DIALOG_BODY}>
        <Alert intent="primary">
          <strong>{intl.get('api_key.important')}:</strong>{' '}
          {intl.get('api_key.display_warning')}
        </Alert>

        <FormGroup label={intl.get('api_key.label')}>
          <InputGroup
            value={apiKey || ''}
            readOnly
            rightElement={
              <Tooltip
                content={intl.get('api_key.copy_to_clipboard')}
                position={Position.TOP}
              >
                <Button
                  onClick={handleCopy}
                  minimal
                  icon={<Icon icon={'clipboard'} iconSize={16} />}
                />
              </Tooltip>
            }
          />
        </FormGroup>
      </div>

      <div className={Classes.DIALOG_FOOTER}>
        <div className={Classes.DIALOG_FOOTER_ACTIONS}>
          <Button intent={Intent.PRIMARY} onClick={onClose}>
            {intl.get('done')}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
