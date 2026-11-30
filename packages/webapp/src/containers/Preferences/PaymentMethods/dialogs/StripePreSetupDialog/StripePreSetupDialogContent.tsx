import {
  Button,
  Checkbox,
  DialogBody,
  DialogFooter,
  Intent,
} from '@blueprintjs/core';
import { useState } from 'react';
import styled from 'styled-components';
import { AppToaster } from '@/components';
import { Stack } from '@/components';
import { useDialogContext } from '@/components/Dialog/DialogProvider';
import { useConnectStripeAccount } from '@/hooks/query/stripe-integration';
import { useDialogActions } from '@/hooks/state';
import { CreditCard2Icon } from '@/icons/CreditCard2';
import { DollarIcon } from '@/icons/Dollar';
import { LayoutAutoIcon } from '@/icons/LayoutAuto';
import { SwitchIcon } from '@/icons/SwitchIcon';

export function StripePreSetupDialogContent() {
  const { name } = useDialogContext();
  const { closeDialog } = useDialogActions();
  const { mutateAsync: connectStripe } = useConnectStripeAccount();
  const [isRedirecting, setIsRedirecting] = useState<boolean>(false);
  const [hasAcknowledgedPermission, setHasAcknowledgedPermission] =
    useState<boolean>(false);

  // Sends the business to Stripe-hosted onboarding for their own account.
  const handleSetUpBtnClick = () => {
    setIsRedirecting(true);
    connectStripe()
      .then(({ url }) => {
        window.location.href = url;
      })
      .catch(() => {
        setIsRedirecting(false);
        AppToaster.show({
          message: 'We couldn’t open Stripe set-up. Please try again.',
          intent: Intent.DANGER,
        });
      });
  };
  // Handle cancel button click.
  const handleCancelBtnClick = () => {
    closeDialog(name);
  };

  return (
    <>
      <DialogBody>
        <Stack style={{ paddingTop: 10, paddingBottom: 20 }}>
          <PaymentFeatureItem>
            <PaymentFeatureIcon>
              <LayoutAutoIcon size={16} />
            </PaymentFeatureIcon>{' '}
            Connect your own Stripe account, or create one with Stripe. Payments
            go straight to your Stripe account: Stewardry never holds your money
            and takes no fee.
          </PaymentFeatureItem>

          <PaymentFeatureItem>
            <PaymentFeatureIcon>
              <DollarIcon size={16} />
            </PaymentFeatureIcon>{' '}
            Stripe charges its own fee on each card payment. Refunds and
            disputes are handled in your Stripe dashboard; record them in
            Stewardry yourself.
          </PaymentFeatureItem>

          <PaymentFeatureItem>
            <PaymentFeatureIcon>
              <CreditCard2Icon size={16} />
            </PaymentFeatureIcon>{' '}
            Customers can pay an invoice by credit or debit card, or with Apple
            Pay or Google Pay, from the link in your invoice email.
          </PaymentFeatureItem>

          <PaymentFeatureItem>
            <PaymentFeatureIcon>
              <SwitchIcon size={16} />
            </PaymentFeatureIcon>{' '}
            You can switch card payments on or off for each invoice.
          </PaymentFeatureItem>

          <StripePermissionNotice>
            Stripe will ask for your business details and bank account. When you
            finish, you come back here and card payments switch on.
          </StripePermissionNotice>

          <Checkbox
            checked={hasAcknowledgedPermission}
            label="I understand and want to continue to Stripe."
            onChange={(event) =>
              setHasAcknowledgedPermission(event.currentTarget.checked)
            }
          />
        </Stack>
      </DialogBody>

      <DialogFooter
        actions={
          <>
            <Button onClick={handleCancelBtnClick}>Cancel</Button>
            <Button
              intent={Intent.PRIMARY}
              onClick={handleSetUpBtnClick}
              loading={isRedirecting}
              disabled={!hasAcknowledgedPermission}
            >
              Set Up Stripe
            </Button>
          </>
        }
      ></DialogFooter>
    </>
  );
}

const PaymentFeatureItem = styled('div')`
  padding-left: 20px;
  position: relative;
  padding-left: 50px;
`;

const PaymentFeatureIcon = styled('span')`
  position: absolute;
  left: 12px;
  top: 2px;
  color: var(--color-primary);
`;

const StripePermissionNotice = styled('p')`
  margin: 4px 12px 0;
  color: var(--color-gray-700);
  line-height: 1.45;
`;
