import { Intent } from '@blueprintjs/core';
import { AuthField, AuthForm } from './AuthForm';
import React from 'react';
import intl from 'react-intl-universal';
import styled from 'styled-components';
import { AuthSubmitButton } from './_components';
import { FormattedMessage as T } from '@/components';

/**
 * Send reset password form.
 */
export function SendResetPasswordForm({
  isSubmitting,
}: {
  isSubmitting: boolean;
}) {
  return (
    <AuthForm>
      <TopParagraph>
        <T id={'enter_the_email_address_associated_with_your_account'} />
      </TopParagraph>

      <AuthField
        name={'crediential'}
        label={intl.get('email_address')}
        large
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
      />

      <AuthSubmitButton
        type={'submit'}
        intent={Intent.PRIMARY}
        fill={true}
        large={true}
        loading={isSubmitting}
      >
        Send reset link
      </AuthSubmitButton>
    </AuthForm>
  );
}

const TopParagraph = styled.p`
  margin-bottom: 1.6rem;
  opacity: 0.8;
`;
