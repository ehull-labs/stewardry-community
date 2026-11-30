import {
  Classes,
  Button,
  Intent,
  HTMLSelect,
  Radio,
  RadioGroup,
  Callout,
} from '@blueprintjs/core';
import { Form, useFormikContext } from 'formik';
import React from 'react';
import intl from 'react-intl-universal';
import { ScopePicker } from './ScopePicker';
import type { WithDialogActionsProps } from '@/containers/Dialog/withDialogActions';
import type { GenerateApiKeyBody } from '@bigcapital/sdk-ts';
import { FFormGroup, FInputGroup, FormattedMessage as T } from '@/components';
import { withDialogActions } from '@/containers/Dialog/withDialogActions';
import { useApiKeyScopes } from '@/hooks/query/marketplace';
import { compose } from '@/utils';

/**
 * The granted scopes, typed from the generated request body rather than as
 * loose strings, so a scope the server does not know is a compile error here
 * rather than a 400 at submit.
 */
export type ApiKeyScope = NonNullable<GenerateApiKeyBody['scopes']>[number];

export interface ApiKeyFormValues {
  name: string;
  accessMode: 'scoped' | 'full';
  scopes: ApiKeyScope[];
  expiresInDays: string;
}

/**
 * Expiry options. "Never" is present because long-lived integration keys are a
 * real need, but it is not the default — an unbounded credential should be a
 * thing someone picked.
 */
const EXPIRY_OPTIONS = [
  { value: '30', labelKey: 'api_key.expiry.30' },
  { value: '90', labelKey: 'api_key.expiry.90' },
  { value: '365', labelKey: 'api_key.expiry.365' },
  { value: '', labelKey: 'api_key.expiry.never' },
];

interface ApiKeysGenerateFormContentProps extends WithDialogActionsProps {
  dialogName: string;
}

/**
 * API Keys Generate form content.
 */
function ApiKeysGenerateFormContentInner({
  dialogName,
  closeDialog,
}: ApiKeysGenerateFormContentProps): React.ReactElement {
  const { values, setFieldValue, isSubmitting } =
    useFormikContext<ApiKeyFormValues>();
  const { data: scopeCatalogue, isLoading: isScopesLoading } =
    useApiKeyScopes();

  const handleClose = () => {
    closeDialog(dialogName);
  };

  return (
    <Form>
      <div className={Classes.DIALOG_BODY}>
        {/* ----------- Name ----------- */}
        <FFormGroup name={'name'} label={intl.get('api_key.name')}>
          <FInputGroup
            name={'name'}
            placeholder={intl.get('api_key.name_placeholder')}
          />
        </FFormGroup>

        {/* ----------- Expiry ----------- */}
        <FFormGroup name={'expiresInDays'} label={intl.get('api_key.expires')}>
          <HTMLSelect
            fill={true}
            value={values.expiresInDays}
            disabled={isSubmitting}
            onChange={(event) =>
              setFieldValue('expiresInDays', event.currentTarget.value)
            }
            options={EXPIRY_OPTIONS.map((option) => ({
              value: option.value,
              label: intl.get(option.labelKey),
            }))}
          />
        </FFormGroup>

        {/* ----------- Access mode ----------- */}
        <RadioGroup
          label={intl.get('api_key.permissions')}
          selectedValue={values.accessMode}
          disabled={isSubmitting}
          onChange={(event) =>
            setFieldValue('accessMode', event.currentTarget.value)
          }
        >
          <Radio
            value={'scoped'}
            label={intl.get('api_key.access_scoped')}
            data-testId={'api-key-access-scoped'}
          />
          <Radio
            value={'full'}
            label={intl.get('api_key.access_full')}
            data-testId={'api-key-access-full'}
          />
        </RadioGroup>

        {values.accessMode === 'full' ? (
          // The unscoped key is bounded only by its owner's role, so it says so
          // here rather than being the quiet default it used to be.
          <Callout intent={Intent.DANGER} icon={null}>
            {intl.get('api_key.full_access_warning')}
          </Callout>
        ) : isScopesLoading ? (
          <p className={Classes.TEXT_MUTED}>{intl.get('loading')}</p>
        ) : (
          <ScopePicker
            scopes={scopeCatalogue ?? []}
            selected={values.scopes}
            disabled={isSubmitting}
            onChange={(scopes) =>
              setFieldValue('scopes', scopes as ApiKeyScope[])
            }
          />
        )}
      </div>

      <div className={Classes.DIALOG_FOOTER}>
        <div className={Classes.DIALOG_FOOTER_ACTIONS}>
          <Button onClick={handleClose} disabled={isSubmitting}>
            <T id={'cancel'} />
          </Button>

          <Button
            intent={Intent.PRIMARY}
            type="submit"
            disabled={
              isSubmitting ||
              (values.accessMode === 'scoped' && values.scopes.length === 0)
            }
            loading={isSubmitting}
            style={{ minWidth: '100px' }}
          >
            <T id={'api_key.generate'} />
          </Button>
        </div>
      </div>
    </Form>
  );
}

export const ApiKeysGenerateFormContent = compose(withDialogActions)(
  ApiKeysGenerateFormContentInner,
);
