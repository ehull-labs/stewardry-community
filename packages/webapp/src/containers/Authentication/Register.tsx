import { Intent } from '@blueprintjs/core';
import { Formik, FormikHelpers } from 'formik';
import intl from 'react-intl-universal';
import { Link, useLocation } from 'react-router-dom';
import {
  AuthFooterLinks,
  AuthFooterLink,
  AuthInlineLink,
  AuthInsiderCard,
} from './_components';
import { useAuthMetaBoot } from './AuthMetaBoot';
import { AuthHeading } from './_components';
import { referralCodeFromSearch } from './referral';
import { RegisterForm } from './RegisterForm';
import {
  RegisterSchema,
  RegisterValues,
  transformRegisterErrorsToForm,
  transformRegisterToastMessages,
} from './utils';
import type { ApiError } from 'openapi-typescript-fetch';
import { AppToaster, FormattedMessage as T } from '@/components';
import { AuthInsider } from '@/containers/Authentication/AuthInsider';
import { useAuthLogin, useAuthRegister } from '@/hooks/query/authentication';
import { trackAnalyticsEvent } from '@/components/Analytics/AnalyticsConsent';

const initialValues: RegisterValues = {
  first_name: '',
  last_name: '',
  email: '',
  password: '',
};

/**
 * Register form.
 */
export function RegisterUserForm() {
  const { signupDisabled, isAuthMetaError } = useAuthMetaBoot();
  const { mutateAsync: authLoginMutate } = useAuthLogin();
  const { mutateAsync: authRegisterMutate } = useAuthRegister();
  const { search } = useLocation();
  const referralCode = referralCodeFromSearch(search);

  const handleSubmit = (
    values: RegisterValues,
    { setSubmitting, setErrors }: FormikHelpers<RegisterValues>,
  ) => {
    authRegisterMutate({
      firstName: values.first_name,
      lastName: values.last_name,
      email: values.email,
      password: values.password,
      // From a `?ref=` sign-up link; passed on to billing, if connected.
      ...(referralCode ? { referralCode } : {}),
    })
      .then(() => {
        trackAnalyticsEvent('sign_up');
        authLoginMutate({
          email: values.email,
          password: values.password,
        })
          .then(() => trackAnalyticsEvent('login'))
          .catch(() => {
            AppToaster.show({
              message: intl.get('something_wentwrong'),
              intent: Intent.SUCCESS,
            });
          });
      })
      .catch((response: ApiError) => {
        const errors =
          (response.data?.errors as Array<{ type?: string }> | undefined) ?? [];

        const formErrors = transformRegisterErrorsToForm(errors);
        const toastMessages = transformRegisterToastMessages(errors);

        toastMessages.forEach((toastMessage) => {
          AppToaster.show(toastMessage);
        });
        setErrors(formErrors);
        setSubmitting(false);
      });
  };

  if (signupDisabled) {
    return (
      <AuthInsider>
        <AuthInsiderCard>
          <AuthHeading>
            {isAuthMetaError
              ? 'Registration is temporarily unavailable'
              : 'Registration is currently closed'}
          </AuthHeading>
          <p>
            {isAuthMetaError
              ? 'Please try again later, or sign in if you already have an account.'
              : 'New accounts cannot be created here. If you already have an account, sign in below.'}
          </p>
          <AuthInlineLink to="/auth/login">Sign in</AuthInlineLink>
        </AuthInsiderCard>
      </AuthInsider>
    );
  }
  return (
    <AuthInsider>
      <AuthInsiderCard>
        <Formik
          initialValues={initialValues}
          validationSchema={RegisterSchema}
          onSubmit={handleSubmit}
          component={RegisterForm}
        />
      </AuthInsiderCard>

      <RegisterFooterLinks />
    </AuthInsider>
  );
}

function RegisterFooterLinks() {
  return (
    <AuthFooterLinks>
      <AuthFooterLink>
        <T id={'return_to'} />{' '}
        <Link to={'/auth/login'}>
          <T id={'sign_in'} />
        </Link>
      </AuthFooterLink>

      <AuthFooterLink>
        <Link to={'/auth/send_reset_password'}>
          <T id={'forgot_my_password'} />
        </Link>
      </AuthFooterLink>
    </AuthFooterLinks>
  );
}
