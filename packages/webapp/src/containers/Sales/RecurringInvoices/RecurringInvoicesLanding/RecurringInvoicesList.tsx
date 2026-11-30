import {
  Alignment,
  Button,
  Classes,
  Intent,
  NavbarGroup,
} from '@blueprintjs/core';
import moment from 'moment';
import React, { useEffect, useMemo, useState } from 'react';
import { useHistory, useParams } from 'react-router-dom';
import { describeSchedule, profileAmount } from '../schedule';
import { ACTION_TEXT, RecurringStatusTag } from '../utils';
import type {
  RecurringInvoice,
  RecurringInvoiceStatus,
} from '@bigcapital/sdk-ts';
import {
  Can,
  DashboardActionsBar,
  DashboardContentTable,
  DashboardPageContent,
  DataTable,
  EmptyStatus,
  TableSkeletonHeader,
  TableSkeletonRows,
} from '@/components';
import { AbilitySubject, SaleInvoiceAction } from '@/constants/abilityOption';
import { DRAWERS } from '@/constants/drawers';
import { index as InvoiceDetailDrawer } from '@/containers/Drawers/InvoiceDetailDrawer';
import { useRecurringInvoices } from '@/hooks/query';
import { useDrawerActions } from '@/hooks/state';
import { formattedAmount } from '@/utils';

type StatusFilter = 'all' | RecurringInvoiceStatus;

const FILTERS: Array<{ value: StatusFilter; text: string }> = [
  { value: 'all', text: 'All' },
  { value: 'active', text: 'Active' },
  { value: 'paused', text: 'Paused' },
  { value: 'finished', text: 'Finished' },
];

const showDate = (date: string | null | undefined) =>
  date ? moment(date).format('D MMM YYYY') : '—';

/**
 * Recurring invoices: every saved invoice and schedule, with what each will
 * do next. `/recurring-invoices/:id` opens one, as the failure email links.
 */
export function RecurringInvoicesList() {
  const { id } = useParams<{ id?: string }>();
  const history = useHistory();
  const { openDrawer } = useDrawerActions();
  const [filter, setFilter] = useState<StatusFilter>('all');
  const { data: profiles, isLoading, isFetching } = useRecurringInvoices();

  useEffect(() => {
    const profileId = Number(id);
    if (Number.isInteger(profileId) && profileId > 0) {
      openDrawer(DRAWERS.RECURRING_INVOICE_DETAILS, { profileId });
    }
    // Only when the address names a recurring invoice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const rows = useMemo(
    () =>
      (profiles ?? []).filter(
        (profile) => filter === 'all' || profile.status === filter,
      ),
    [profiles, filter],
  );

  const columns = useMemo(
    () => [
      {
        id: 'customer',
        Header: 'Customer',
        accessor: (row: RecurringInvoice) => row.customer?.displayName ?? '',
        width: 200,
      },
      {
        id: 'schedule',
        Header: 'Repeats',
        accessor: (row: RecurringInvoice) =>
          describeSchedule(row.unit, row.interval),
        width: 180,
      },
      {
        id: 'next',
        Header: 'Next invoice',
        accessor: (row: RecurringInvoice) =>
          row.status === 'active' ? showDate(row.nextOccurrenceDate) : '—',
        width: 120,
      },
      {
        id: 'action',
        Header: 'Each invoice is',
        accessor: (row: RecurringInvoice) => ACTION_TEXT[row.action],
        width: 150,
      },
      {
        id: 'made',
        Header: 'Made',
        accessor: (row: RecurringInvoice) =>
          row.invoicesLimit
            ? `${row.invoicesMade} of ${row.invoicesLimit}`
            : String(row.invoicesMade),
        width: 80,
      },
      {
        id: 'amount',
        Header: 'Amount',
        accessor: (row: RecurringInvoice) =>
          formattedAmount(profileAmount(row), row.currencyCode),
        width: 120,
        align: 'right',
      },
      {
        id: 'status',
        Header: 'Status',
        accessor: 'status',
        Cell: ({ row }: { row: { original: RecurringInvoice } }) => (
          <RecurringStatusTag status={row.original.status} />
        ),
        width: 100,
      },
    ],
    [],
  );

  // Opens it here, and puts it in the address so the page can be shared.
  const openProfile = (profileId: number) => {
    openDrawer(DRAWERS.RECURRING_INVOICE_DETAILS, { profileId });
    history.replace(`/recurring-invoices/${profileId}`);
  };

  const isEmpty = !isLoading && (profiles ?? []).length === 0;

  return (
    <>
      <InvoiceDetailDrawer name={DRAWERS.INVOICE_DETAILS} />
      <DashboardActionsBar>
        <NavbarGroup>
          {FILTERS.map((each) => (
            <Button
              key={each.value}
              className={Classes.MINIMAL}
              text={each.text}
              active={filter === each.value}
              onClick={() => setFilter(each.value)}
            />
          ))}
        </NavbarGroup>
        <NavbarGroup align={Alignment.RIGHT}>
          <Can I={SaleInvoiceAction.Create} a={AbilitySubject.Invoice}>
            <Button
              className={Classes.MINIMAL}
              icon={'plus'}
              text={'New invoice'}
              onClick={() => history.push('/invoices/new')}
            />
          </Can>
        </NavbarGroup>
      </DashboardActionsBar>

      <DashboardPageContent>
        {isEmpty ? (
          <EmptyStatus
            title="No recurring invoices yet"
            description={
              <p>
                A recurring invoice makes the same invoice for a customer on a
                schedule, weekly, monthly, quarterly or yearly. To set one up,
                choose Make recurring on an invoice, or on a new invoice before
                you save it.
              </p>
            }
            action={
              <Can I={SaleInvoiceAction.Create} a={AbilitySubject.Invoice}>
                <Button
                  intent={Intent.PRIMARY}
                  large={true}
                  onClick={() => history.push('/invoices/new')}
                >
                  Create an invoice
                </Button>
              </Can>
            }
          />
        ) : (
          <DashboardContentTable>
            <DataTable
              columns={columns}
              data={rows}
              loading={isLoading}
              headerLoading={isLoading}
              progressBarLoading={isFetching}
              sticky={true}
              noInitialFetch={true}
              TableLoadingRenderer={TableSkeletonRows}
              TableHeaderSkeletonRenderer={TableSkeletonHeader}
              onCellClick={(cell: { row: { original: RecurringInvoice } }) =>
                openProfile(cell.row.original.id)
              }
            />
          </DashboardContentTable>
        )}
      </DashboardPageContent>
    </>
  );
}
