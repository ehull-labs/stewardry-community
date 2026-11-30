import { Button, Spinner } from '@blueprintjs/core';
import React, { createContext, useContext, ReactNode } from 'react';
import { Helmet } from 'react-helmet';
import styles from './PaymentPortal.module.scss';
import {
  GetInvoicePaymentLinkResponse,
  useGetInvoicePaymentLink,
} from '@/hooks/query/payment-link';

interface PaymentPortalContextType {
  linkId: string;
  sharableLinkMeta: GetInvoicePaymentLinkResponse | undefined;
  isSharableLinkMetaLoading: boolean;
  refreshInvoice: () => Promise<unknown>;
  isRefreshing: boolean;
}

const PaymentPortalContext = createContext<PaymentPortalContextType>(
  {} as PaymentPortalContextType,
);

interface PaymentPortalBootProps {
  linkId: string;
  children: ReactNode;
}

export const PaymentPortalBoot: React.FC<PaymentPortalBootProps> = ({
  linkId,
  children,
}) => {
  const {
    data: sharableLinkMeta,
    isLoading: isSharableLinkMetaLoading,
    isError,
    isFetching,
    refetch,
  } = useGetInvoicePaymentLink(linkId);

  const value = {
    linkId,
    sharableLinkMeta,
    isSharableLinkMetaLoading,
    refreshInvoice: refetch,
    isRefreshing: isFetching,
  };
  if (isSharableLinkMetaLoading) {
    return (
      <main className={`${styles.root} ${styles.statusCard}`} role="status">
        <Helmet>
          <title>Loading invoice | Stewardry</title>
        </Helmet>
        <Spinner size={20} aria-hidden="true" />
        <p>Loading invoice…</p>
      </main>
    );
  }

  // A successful but empty response is not an invoice either. Never mount
  // preview, download or payment controls without the invoice's identity.
  if (
    isError ||
    !sharableLinkMeta?.invoiceNo ||
    !sharableLinkMeta?.organization?.name
  ) {
    return (
      <main className={`${styles.root} ${styles.statusCard}`}>
        <Helmet>
          <title>Invoice link unavailable | Stewardry</title>
        </Helmet>
        <div role="status">
          <h1 className={styles.bigTitle}>Invoice link unavailable</h1>
          <p>
            We couldn’t load this invoice. The link may be invalid or expired,
            or the service may be temporarily unavailable.
          </p>
          <p>Try again, or contact the sender for a new invoice link.</p>
        </div>
        <Button onClick={() => refetch()} loading={isFetching}>
          Try again
        </Button>
      </main>
    );
  }

  return (
    <PaymentPortalContext.Provider value={value}>
      {children}
    </PaymentPortalContext.Provider>
  );
};

export const usePaymentPortalBoot = (): PaymentPortalContextType => {
  const context = useContext(PaymentPortalContext);

  if (!context) {
    throw new Error(
      'usePaymentPortal must be used within a PaymentPortalProvider',
    );
  }
  return context;
};
