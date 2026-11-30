import { Intent } from '@blueprintjs/core';
import { startAuthentication } from '@simplewebauthn/browser';
import { Formik, FormikHelpers } from 'formik';
import { useState } from 'react';
import { batch } from 'react-redux';
import { Link } from 'react-router-dom';
import {
  AuthFooterLinks,
  AuthFooterLink,
  AuthInsiderCard,
  AuthHeading,
} from './_components';
import { useAuthMetaBoot } from './AuthMetaBoot';
import { LoginForm } from './LoginForm';
import {
  LOGIN_ERRORS,
  LoginSchema,
  LoginTotpSchema,
  transformLoginErrorsToToasts,
  LoginValues,
} from './utils';
import type { ApiError } from 'openapi-typescript-fetch';
import { AppToaster as Toaster, FormattedMessage as T } from '@/components';
import { AuthInsider } from '@/containers/Authentication/AuthInsider';
import { authenticateWithPasskey } from '@/containers/Security/passkeys';
import { useAuthLogin } from '@/hooks/query';
import { setAuthLoginCookies } from '@/hooks/query/authentication/queries';
import {
  useSetAuthToken,
  useSetAuthUserId,
  useSetOrganizationId,
} from '@/hooks/state';
import { useAuthApiRequest } from '@/hooks/useRequest';
import { trackAnalyticsEvent } from '@/components/Analytics/AnalyticsConsent';

const initialValues: LoginValues = {
  crediential: '',
  password: '',
  totpCode: '',
  keepLoggedIn: false,
};

/**
 * Login page.
 */
export function Login() {
  const { mutateAsync: loginMutate } = useAuthLogin();
  const authRequest = useAuthApiRequest();
  const setAuthToken = useSetAuthToken();
  const setOrganizationId = useSetOrganizationId();
  const setUserId = useSetAuthUserId();
  // Only accounts with two-step verification on are asked for a code, and the
  // server is the one that says so, after the password has checked out.
  const [totpRequired, setTotpRequired] = useState<boolean>(false);

  const handleSubmit = (
    values: LoginValues,
    { setSubmitting }: FormikHelpers<LoginValues>,
  ) => {
    loginMutate({
      email: values.crediential,
      password: values.password,
      totpCode: (totpRequired && values.totpCode.trim()) || undefined,
    })
      .then(() => trackAnalyticsEvent('login'))
      .catch((response: ApiError) => {
        if (response.data?.code === LOGIN_ERRORS.TOTP_REQUIRED) {
          setTotpRequired(true);
        }
        const toastMessages = transformLoginErrorsToToasts(response.data);

        toastMessages.forEach((toastMessage) => {
          Toaster.show(toastMessage);
        });
        setSubmitting(false);
      });
  };

  const signInWithPasskey = async () => {
    try {
      const data = await authenticateWithPasskey(
        authRequest.post,
        startAuthentication,
      );
      setAuthLoginCookies(data);
      batch(() => {
        setAuthToken(data.access_token ?? data.accessToken ?? '');
        setOrganizationId(data.organization_id ?? data.organizationId ?? '');
        setUserId(String(data.user_id ?? data.userId ?? ''));
      });
      trackAnalyticsEvent('login');
    } catch (error) {
      Toaster.show({
        message: 'Passkey sign-in was cancelled or could not be verified.',
        intent: Intent.DANGER,
      });
    }
  };

  return (
    <AuthInsider>
      <AuthInsiderCard>
        <AuthHeading>Sign in</AuthHeading>
        <Formik
          initialValues={initialValues}
          validationSchema={totpRequired ? LoginTotpSchema : LoginSchema}
          onSubmit={handleSubmit}
        >
          {({ isSubmitting }) => (
            <LoginForm
              isSubmitting={isSubmitting}
              totpRequired={totpRequired}
            />
          )}
        </Formik>
        <button
          className="bp4-button bp4-fill bp4-large"
          type="button"
          onClick={signInWithPasskey}
          style={{ marginTop: 12 }}
        >
          Sign in with a passkey
        </button>
      </AuthInsiderCard>

      <LoginFooterLinks />
    </AuthInsider>
  );
}

function LoginFooterLinks() {
  const { signupDisabled } = useAuthMetaBoot();

  return (
    <AuthFooterLinks>
      {!signupDisabled && (
        <AuthFooterLink>
          <T id={'dont_have_an_account'} />{' '}
          <Link to={'/auth/register'}>
            <T id={'sign_up'} />
          </Link>
        </AuthFooterLink>
      )}
      <AuthFooterLink>
        <Link to={'/auth/send_reset_password'}>
          <T id={'forgot_my_password'} />
        </Link>
      </AuthFooterLink>
    </AuthFooterLinks>
  );
}
