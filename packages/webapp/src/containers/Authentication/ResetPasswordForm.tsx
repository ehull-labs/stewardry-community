import { Intent } from '@blueprintjs/core';
import { AuthField, AuthForm } from './AuthForm';
import React from 'react';
import intl from 'react-intl-universal';
import { AuthSubmitButton } from './_components';

/**
 * Reset password form.
 */
export function ResetPasswordForm({ isSubmitting }: { isSubmitting: boolean }) {
  return (
    <AuthForm>
      <AuthField
        name={'password'}
        label={intl.get('new_password')}
        type={'password'}
        autoComplete="new-password"
        large
      />

      <AuthField
        name={'confirm_password'}
        label="Confirm new password"
        type={'password'}
        autoComplete="new-password"
        large
      />

      <AuthSubmitButton
        fill={true}
        intent={Intent.PRIMARY}
        type="submit"
        loading={isSubmitting}
        large={true}
      >
        Save new password
      </AuthSubmitButton>
    </AuthForm>
  );
}
