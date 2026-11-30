import { Button, Intent } from '@blueprintjs/core';
import { Tooltip2 } from '@blueprintjs/popover2';
import React, { useState } from 'react';
import intl from 'react-intl-universal';
import { AuthSubmitButton } from './_components';
import { AuthField, AuthForm } from './AuthForm';
import { FCheckbox, T } from '@/components';

/**
 * Login form. The authenticator field only appears once the server has said
 * this account has two-step verification on.
 */
export function LoginForm({
  isSubmitting,
  totpRequired,
}: {
  isSubmitting: boolean;
  totpRequired: boolean;
}) {
  const [showPassword, setShowPassword] = useState<boolean>(false);

  // Handle password revealer changing.
  const handleLockClick = () => {
    setShowPassword(!showPassword);
  };

  const lockButton = (
    <Tooltip2 content={`${showPassword ? 'Hide' : 'Show'} Password`}>
      <Button
        type="button"
        aria-label={showPassword ? 'Hide password' : 'Show password'}
        aria-pressed={showPassword}
        icon={showPassword ? 'unlock' : 'lock'}
        intent={Intent.WARNING}
        minimal={true}
        onClick={handleLockClick}
        small={true}
      />
    </Tooltip2>
  );

  return (
    <AuthForm>
      <AuthField
        name={'crediential'}
        label={intl.get('email_address')}
        large={true}
        type="email"
        inputMode="email"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
      />

      <AuthField
        name={'password'}
        label={intl.get('password')}
        large={true}
        type={showPassword ? 'text' : 'password'}
        autoComplete="current-password"
        rightElement={lockButton}
      />

      {totpRequired && (
        <>
          <p className="bp4-text-muted">
            Two-step verification is on for this account. Enter the 6-digit code
            from your authenticator app, or one of your recovery codes.
          </p>
          <AuthField
            name={'totpCode'}
            label={'Authenticator or recovery code'}
            large={true}
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
            autoFocus={true}
          />
        </>
      )}

      <FCheckbox name={'keepLoggedIn'}>
        <T id={'keep_me_logged_in'} />
      </FCheckbox>

      <AuthSubmitButton
        type={'submit'}
        intent={Intent.PRIMARY}
        fill={true}
        large={true}
        loading={isSubmitting}
      >
        <T id={'log_in'} />
      </AuthSubmitButton>
    </AuthForm>
  );
}
