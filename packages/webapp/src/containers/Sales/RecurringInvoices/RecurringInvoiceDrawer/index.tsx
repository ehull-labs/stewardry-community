import React from 'react';
import { Drawer, DrawerSuspense } from '@/components';
import { withDrawers, WithDrawersProps } from '@/containers/Drawer/withDrawers';
import { compose } from '@/utils';

const RecurringInvoiceDrawerContent = React.lazy(() =>
  import('./RecurringInvoiceDrawerContent').then((m) => ({
    default: m.RecurringInvoiceDrawerContent,
  })),
);

interface RecurringInvoiceDrawerProps extends WithDrawersProps {
  name: string;
}

/**
 * A recurring invoice: its schedule, its lines, what went wrong and the
 * invoices it has made.
 */
function RecurringInvoiceDrawerRoot({
  name,
  isOpen,
  payload,
}: RecurringInvoiceDrawerProps) {
  const profileId = payload?.profileId as number | undefined;

  return (
    <Drawer
      isOpen={isOpen}
      name={name}
      style={{ minWidth: '700px', maxWidth: '1000px' }}
      size={'65%'}
    >
      <DrawerSuspense>
        <RecurringInvoiceDrawerContent profileId={profileId} />
      </DrawerSuspense>
    </Drawer>
  );
}

export const RecurringInvoiceDrawer = compose(withDrawers())(
  RecurringInvoiceDrawerRoot,
);
