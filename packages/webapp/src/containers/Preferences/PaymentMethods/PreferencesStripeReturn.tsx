import { Intent } from '@blueprintjs/core';
import React, { useEffect } from 'react';
import { useHistory } from 'react-router-dom';
import { AppToaster } from '@/components';
import {
  useConnectStripeAccount,
  useRefreshStripeAccount,
} from '@/hooks/query/stripe-integration';

const PAYMENT_METHODS_PATH = '/preferences/payment-methods';

/**
 * Where Stripe onboarding returns. Reads the account's status from Stripe
 * straight away (the webhook may lag) and goes back to payment methods.
 */
export function PreferencesStripeReturn(): React.ReactElement | null {
  const history = useHistory();
  const { mutateAsync: refresh } = useRefreshStripeAccount();

  useEffect(() => {
    refresh()
      .then(({ paymentEnabled }) => {
        AppToaster.show({
          message: paymentEnabled
            ? 'Stripe is connected. Customers can now pay your invoices by card.'
            : 'Stripe still needs a few details before you can take card payments. You can finish setting it up at any time.',
          intent: paymentEnabled ? Intent.SUCCESS : Intent.WARNING,
        });
      })
      .catch(() => {
        AppToaster.show({
          message: 'We couldn’t check your Stripe account. Please try again.',
          intent: Intent.DANGER,
        });
      })
      .finally(() => history.replace(PAYMENT_METHODS_PATH));
  }, [history, refresh]);

  return null;
}

/**
 * Where Stripe sends the business when an onboarding link has expired:
 * fetch a fresh link and carry on.
 */
export function PreferencesStripeRefresh(): React.ReactElement | null {
  const history = useHistory();
  const { mutateAsync: connect } = useConnectStripeAccount();

  useEffect(() => {
    connect()
      .then(({ url }) => {
        window.location.href = url;
      })
      .catch(() => {
        AppToaster.show({
          message: 'We couldn’t reopen Stripe set-up. Please try again.',
          intent: Intent.DANGER,
        });
        history.replace(PAYMENT_METHODS_PATH);
      });
  }, [connect, history]);

  return null;
}
