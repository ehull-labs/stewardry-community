import { Text, Classes, Button, Intent } from '@blueprintjs/core';
import { css } from '@emotion/css';
import clsx from 'classnames';
import styles from './PaymentPortal.module.scss';
import { usePaymentPortalBoot } from './PaymentPortalBoot';
import { AppToaster, Box, Group, Stack } from '@/components';
import { STEWARDRY_URL } from '@/constants';
import { DRAWERS } from '@/constants/drawers';
import {
  useCreateStripeCheckoutSession,
  useGeneratePaymentLinkInvoicePdf,
} from '@/hooks/query/payment-link';
import { useDrawerActions } from '@/hooks/state';
import { downloadFile } from '@/hooks/useDownloadFile';

export function PaymentPortal() {
  const { openDrawer } = useDrawerActions();
  const { sharableLinkMeta, linkId, refreshInvoice, isRefreshing } =
    usePaymentPortalBoot();
  const {
    mutateAsync: createStripeCheckoutSession,
    isPending: isStripeCheckoutLoading,
  } = useCreateStripeCheckoutSession();

  const {
    mutateAsync: generatePaymentLinkInvoice,
    isPending: isInvoiceGenerating,
  } = useGeneratePaymentLinkInvoicePdf();

  // Handles invoice preview button click.
  const handleInvoicePreviewBtnClick = () => {
    openDrawer(DRAWERS.PAYMENT_INVOICE_PREVIEW);
  };

  // Handles invoice download button click.
  const handleInvoiceDownloadBtnClick = () => {
    generatePaymentLinkInvoice({ paymentLinkId: linkId })
      .then((data) => {
        downloadFile(
          data,
          `Invoice ${sharableLinkMeta?.invoiceNo}`,
          'application/pdf',
        );
      })
      .catch(() => {
        AppToaster.show({
          intent: Intent.DANGER,
          message: 'Something went wrong.',
        });
      });
  };

  // handles the pay button click.
  const handlePayButtonClick = () => {
    createStripeCheckoutSession({ linkId })
      .then((session) => {
        window.location.assign(session.redirectTo);
      })
      .catch(() => {
        refreshInvoice();
        AppToaster.show({
          intent: Intent.DANGER,
          message:
            'Checkout could not start. Check the latest balance and try again.',
        });
      });
  };

  const settled = sharableLinkMeta!.dueAmount <= 0;
  const paid =
    settled &&
    sharableLinkMeta!.total > 0 &&
    sharableLinkMeta!.paymentAmount >= sharableLinkMeta!.total;
  const status = settled
    ? paid
      ? 'Paid'
      : 'Settled'
    : sharableLinkMeta!.paymentAmount > 0
      ? 'Part-paid'
      : 'Unpaid';
  const adjusted =
    sharableLinkMeta!.total -
      sharableLinkMeta!.paymentAmount -
      sharableLinkMeta!.dueAmount >
    0.005;

  return (
    <Box role="main" className={styles.root} my={'40px'} mx={'auto'}>
      <Stack spacing={0} className={styles.body}>
        <Stack>
          <Group spacing={10}>
            {sharableLinkMeta?.brandingTemplate?.companyLogoUri && (
              <Box
                className={styles.companyLogoWrap}
                style={{
                  backgroundImage: `url(${sharableLinkMeta?.brandingTemplate?.companyLogoUri})`,
                }}
              ></Box>
            )}
            <Text>{sharableLinkMeta?.organization?.name}</Text>
          </Group>

          <Stack spacing={6}>
            <h1 className={styles.bigTitle}>
              {sharableLinkMeta?.organization?.name}: invoice for{' '}
              {sharableLinkMeta?.totalFormatted}
            </h1>
            <Group spacing={10}>
              <Text
                role="status"
                aria-live="polite"
                className={clsx(Classes.TEXT_MUTED, styles.invoiceDueDate)}
              >
                {settled
                  ? 'No outstanding balance.'
                  : `Invoice due ${sharableLinkMeta?.dueDateFormatted}`}{' '}
                <strong>{status}</strong>
              </Text>
            </Group>
          </Stack>

          <Stack className={styles.address} spacing={2}>
            <Box className={styles.customerName}>
              {sharableLinkMeta?.customerName}
            </Box>

            {sharableLinkMeta?.formattedCustomerAddress && (
              <Box
                dangerouslySetInnerHTML={{
                  __html: sharableLinkMeta?.formattedCustomerAddress,
                }}
              />
            )}
          </Stack>

          <h2 className={styles.invoiceNumber}>
            Invoice {sharableLinkMeta?.invoiceNo}
          </h2>

          <Stack spacing={0} className={styles.totals}>
            <Group
              position={'apart'}
              className={clsx(styles.totalItem, styles.borderBottomGray)}
            >
              <Text>Subtotal</Text>
              <Text>{sharableLinkMeta?.subtotalFormatted}</Text>
            </Group>

            <Group position={'apart'} className={styles.totalItem}>
              <Text>Total</Text>
              <Text style={{ fontWeight: 500 }}>
                {sharableLinkMeta?.totalFormatted}
              </Text>
            </Group>

            {sharableLinkMeta?.taxes?.map((tax, key) => (
              <Group key={key} position={'apart'} className={styles.totalItem}>
                <Text>{tax?.name}</Text>
                <Text>{tax?.taxRateAmountFormatted}</Text>
              </Group>
            ))}
            <Group
              position={'apart'}
              className={clsx(styles.totalItem, styles.borderBottomGray)}
            >
              <Text>Payments received (−)</Text>
              <Text>{sharableLinkMeta?.paymentAmountFormatted}</Text>
            </Group>

            <Group
              position={'apart'}
              className={clsx(styles.totalItem, styles.borderBottomDark)}
            >
              <Text>Balance due</Text>
              <Text style={{ fontWeight: 500 }}>
                {sharableLinkMeta?.dueAmountFormatted}
              </Text>
            </Group>
          </Stack>
        </Stack>

        {adjusted && (
          <Text>Balance includes credits or other adjustments.</Text>
        )}
        {!settled && (
          <div className={styles.buyNote}>
            <p>
              Already paid? Confirmation can take a moment. Refresh the status
              before trying again.
            </p>
            <Button
              minimal
              onClick={() => refreshInvoice()}
              loading={isRefreshing}
            >
              Refresh payment status
            </Button>
          </div>
        )}
        <Stack spacing={8} className={styles.footerButtons}>
          <Button
            minimal
            className={clsx(styles.footerButton, styles.downloadInvoiceButton)}
            onClick={handleInvoiceDownloadBtnClick}
            loading={isInvoiceGenerating}
          >
            Download Invoice
          </Button>

          <Button
            onClick={handleInvoicePreviewBtnClick}
            className={clsx(styles.footerButton, styles.viewInvoiceButton)}
          >
            View Invoice
          </Button>

          {!settled &&
            sharableLinkMeta?.isReceivable &&
            sharableLinkMeta?.hasStripePaymentMethod && (
              <Button
                intent={Intent.PRIMARY}
                className={clsx(
                  styles.footerButton,
                  styles.buyButton,
                  css`
                    &.bp4-button.bp4-intent-primary {
                      background-color: var(--payment-page-primary-button);

                      &:hover,
                      &:focus {
                        background-color: var(
                          --payment-page-primary-button-hover
                        );
                      }
                    }
                  `,
                )}
                loading={isStripeCheckoutLoading}
                onClick={handlePayButtonClick}
              >
                Pay {sharableLinkMeta?.dueAmountFormatted}
              </Button>
            )}
        </Stack>

        {!settled &&
          sharableLinkMeta?.isReceivable &&
          sharableLinkMeta?.hasStripePaymentMethod && (
            // Names the merchant taking the money. It used to name a hardcoded
            // third company on a page the merchant's own customer reads, and
            // it appeared even on invoices that cannot be paid here at all.
            <Text className={clsx(Classes.TEXT_MUTED, styles.buyNote)}>
              By confirming your payment, you allow{' '}
              {sharableLinkMeta?.organization?.name} to charge you for this
              payment and save your payment information in accordance with their
              terms.
            </Text>
          )}
      </Stack>

      <Stack spacing={18} className={styles.footer}>
        <Box
          dangerouslySetInnerHTML={{
            __html: sharableLinkMeta?.organization?.addressTextFormatted || '',
          }}
        ></Box>

        <Stack spacing={0} className={styles.footerText}>
          <span>
            Powered by{' '}
            <a
              href={STEWARDRY_URL}
              target={'_blank'}
              rel={'noopener noreferrer'}
              className={styles.poweredByLink}
            >
              Stewardry
            </a>
          </span>
        </Stack>
      </Stack>
    </Box>
  );
}
