import { Intent, Button } from '@blueprintjs/core';
import { Tooltip2 } from '@blueprintjs/popover2';
import { Form } from 'formik';
import React from 'react';
import intl from 'react-intl-universal';
import styled from 'styled-components';
import { AuthSubmitButton, AuthenticationLoadingOverlay } from './_components';
import {
  FFormGroup,
  FInputGroup,
  Row,
  Col,
  FormattedMessage as T,
} from '@/components';
import { LEGAL_PRIVACY_URL, LEGAL_TERMS_URL } from '@/constants';
import { linkedSentence } from '@/utils/linkedSentence';

/**
 * Register form.
 */
export function RegisterForm({ isSubmitting }: { isSubmitting: boolean }) {
  const [showPassword, setShowPassword] = React.useState<boolean>(false);

  // Handle password revealer changing.
  const handleLockClick = () => {
    setShowPassword(!showPassword);
  };

  const lockButton = (
    <Tooltip2 content={`${showPassword ? 'Hide' : 'Show'} Password`}>
      <Button
        icon={showPassword ? 'unlock' : 'lock'}
        intent={Intent.WARNING}
        minimal={true}
        onClick={handleLockClick}
        small={true}
      />
    </Tooltip2>
  );

  return (
    <RegisterFormRoot>
      <Row className={'name-section'}>
        <Col md={6}>
          <FFormGroup name={'first_name'} label={intl.get('first_name')}>
            <FInputGroup name={'first_name'} large={true} />
          </FFormGroup>
        </Col>

        <Col md={6}>
          <FFormGroup name={'last_name'} label={intl.get('last_name')}>
            <FInputGroup name={'last_name'} large={true} />
          </FFormGroup>
        </Col>
      </Row>

      <FFormGroup name={'email'} label={intl.get('email')}>
        <FInputGroup name={'email'} large={true} />
      </FFormGroup>

      <FFormGroup name={'password'} label={intl.get('password')}>
        <FInputGroup
          name={'password'}
          type={showPassword ? 'text' : 'password'}
          rightElement={lockButton}
          large={true}
        />
      </FFormGroup>

      <TermsConditionsText>
        {linkedSentence(
          intl.get('signing_in_or_creating', {
            terms: TERMS_SLOT,
            privacy: PRIVACY_SLOT,
          }),
          {
            [TERMS_SLOT]: (
              <LegalLink href={LEGAL_TERMS_URL}>
                {intl.get('signing_in_or_creating.terms')}
              </LegalLink>
            ),
            [PRIVACY_SLOT]: (
              <LegalLink href={LEGAL_PRIVACY_URL}>
                {intl.get('signing_in_or_creating.privacy')}
              </LegalLink>
            ),
          },
        )}
      </TermsConditionsText>

      <AuthSubmitButton
        className={'btn-register'}
        intent={Intent.PRIMARY}
        type="submit"
        fill={true}
        large={true}
        loading={isSubmitting}
      >
        <T id={'register'} />
      </AuthSubmitButton>

      {isSubmitting && <AuthenticationLoadingOverlay />}
    </RegisterFormRoot>
  );
}

/** Stand-ins for the two links while the sentence is being formatted. */
const TERMS_SLOT = '\u27e6terms\u27e7';
const PRIVACY_SLOT = '\u27e6privacy\u27e7';

const TermsConditionsText = styled.p`
  opacity: 0.8;
  margin-bottom: 1.4rem;
`;

/**
 * A plain anchor, not a router `Link`: these addresses are outside the app.
 * `rel` because `target="_blank"` otherwise hands the opened page a reference
 * back to this one.
 */
const LegalLink = styled.a.attrs({
  target: '_blank',
  rel: 'noopener noreferrer',
})`
  text-decoration: underline;
`;

const RegisterFormRoot = styled(Form)`
  position: relative;
`;
