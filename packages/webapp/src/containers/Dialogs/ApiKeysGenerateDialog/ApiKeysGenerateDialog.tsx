import { Intent } from '@blueprintjs/core';
import { Formik, type FormikHelpers } from 'formik';
import React, { useState } from 'react';
import intl from 'react-intl-universal';
import { ApiKeyDisplayView } from './ApiKeyDisplayView';
import { CreateApiKeyFormSchema as ApiKeysGenerateFormSchema } from './ApiKeysGenerateForm.schema';
import { ApiKeysGenerateFormContent } from './ApiKeysGenerateFormContent';
import type { ApiKeyFormValues } from './ApiKeysGenerateFormContent';
import type { WithDialogActionsProps } from '@/containers/Dialog/withDialogActions';
import { AppToaster, Dialog } from '@/components';
import withDialogRedux from '@/components/DialogReduxConnect';
import { withDialogActions } from '@/containers/Dialog/withDialogActions';
import { useGenerateApiKey } from '@/hooks/query';
import { compose } from '@/utils';

const defaultInitialValues: ApiKeyFormValues = {
  name: '',
  // Scoped is the default and 90 days is the default life: the unbounded,
  // unscoped key is still available and is now something the user picks.
  accessMode: 'scoped',
  scopes: [],
  expiresInDays: '90',
};

interface ApiKeysGenerateDialogContentProps extends WithDialogActionsProps {
  dialogName: string;

  /**
   * The generated key, owned by the dialog rather than by this content, so the
   * dialog can drop its accidental-dismiss affordances while the key is on
   * screen. It is unreadable anywhere else once the dialog closes.
   */
  generatedApiKey: string | null;
  onGenerated: (apiKey: string) => void;
}

/**
 * API Keys Generate form dialog content.
 */
function ApiKeysGenerateDialogContentInner({
  closeDialog,
  dialogName,
  generatedApiKey,
  onGenerated,
}: ApiKeysGenerateDialogContentProps): React.ReactElement {
  const generateApiKeyMutate = useGenerateApiKey();

  // Handles the form submit.
  const handleFormSubmit = (
    values: ApiKeyFormValues,
    { setSubmitting, setErrors }: FormikHelpers<ApiKeyFormValues>,
  ) => {
    const fullAccess = values.accessMode === 'full';
    const form = {
      name: values.name || undefined,
      // The server refuses a request that names neither, so the two are sent
      // as the mutually exclusive pair it expects rather than as an omission.
      ...(fullAccess ? { fullAccess: true } : { scopes: values.scopes }),
      ...(values.expiresInDays
        ? { expiresInDays: Number(values.expiresInDays) }
        : {}),
    };

    // Handle request response errors.
    const handleError = (error: unknown) => {
      const err = error as {
        response?: { data?: { errors?: Record<string, string[]> } };
      };
      const errors = err?.response?.data?.errors;
      if (errors) {
        const errorsTransformed = Object.keys(errors).reduce(
          (acc: Record<string, string>, key) => {
            acc[key] = errors[key][0];
            return acc;
          },
          {},
        );
        setErrors(errorsTransformed);
      }
      setSubmitting(false);
    };

    generateApiKeyMutate.mutate(form, {
      onSuccess: (response) => {
        // This is the only moment the plaintext key exists client-side: the
        // server persists just its digest, so failing to show it here strands
        // the user with a key nobody can ever read.
        if (response?.key) {
          onGenerated(response.key);
        } else {
          AppToaster.show({
            message: intl.get('api_key.generate_no_key_returned'),
            intent: Intent.DANGER,
          });
          setSubmitting(false);
        }
      },
      onError: handleError,
    });
  };

  // If API key has been generated, show the display view
  if (generatedApiKey) {
    return (
      <ApiKeyDisplayView
        dialogName={dialogName}
        apiKey={generatedApiKey}
        onClose={() => closeDialog(dialogName)}
      />
    );
  }

  // Otherwise, show the generate form
  return (
    <Formik
      validationSchema={ApiKeysGenerateFormSchema}
      initialValues={defaultInitialValues}
      onSubmit={handleFormSubmit}
    >
      <ApiKeysGenerateFormContent dialogName={dialogName} />
    </Formik>
  );
}

export const ApiKeysGenerateDialogContent = compose(withDialogActions)(
  ApiKeysGenerateDialogContentInner,
);

/**
 * The dialog itself, which until now did not exist.
 *
 * The content was exported under the dialog's name and rendered directly, so
 * there was no overlay and no modal: the form appeared inline at the foot of
 * whatever page happened to be mounted, on every marketplace screen, asking
 * for an API key name nobody had requested. Wrapping it restores the behaviour
 * the name always implied.
 */
function ApiKeysGenerateDialogInner({
  dialogName,
  isOpen,
  closeDialog,
}: {
  dialogName: string;
  isOpen: boolean;
  closeDialog: (name: string) => void;
}): React.ReactElement {
  const [generatedApiKey, setGeneratedApiKey] = useState<string | null>(null);

  // The dialog is never unmounted, only hidden, and "Done" closes it through
  // redux rather than through Blueprint, so clearing on close has to key off
  // `isOpen` itself. Otherwise the next Generate opens straight onto the
  // previous key.
  React.useEffect(() => {
    if (!isOpen) {
      setGeneratedApiKey(null);
    }
  }, [isOpen]);

  return (
    <Dialog
      name={dialogName}
      title={
        generatedApiKey
          ? intl.get('api_key.dialog.display_title')
          : intl.get('api_key.generate_dialog_title')
      }
      isOpen={isOpen}
      onClose={() => closeDialog(dialogName)}
      canEscapeKeyClose={true}
      // A stray click on the overlay while the key is showing would discard it
      // for good, so that one dismissal is withheld until it has been read.
      // Escape and the close button stay, both being deliberate.
      canOutsideClickClose={!generatedApiKey}
    >
      <ApiKeysGenerateDialogContent
        dialogName={dialogName}
        generatedApiKey={generatedApiKey}
        onGenerated={setGeneratedApiKey}
      />
    </Dialog>
  );
}

export const ApiKeysGenerateDialog = compose(
  withDialogRedux(),
  withDialogActions,
)(ApiKeysGenerateDialogInner);
