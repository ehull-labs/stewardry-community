import {
  Alert,
  Button,
  Callout,
  Classes,
  H5,
  HTMLTable,
  Intent,
  NavbarDivider,
  NavbarGroup,
  Tag,
} from '@blueprintjs/core';
import { css } from '@emotion/css';
import moment from 'moment';
import React, { useState } from 'react';
import { useHistory } from 'react-router-dom';
import {
  describeDueDays,
  describeEnd,
  describeSchedule,
  profileAmount,
} from '../schedule';
import {
  ACTION_TEXT,
  RecurringStatusTag,
  hasFailedOccurrence,
  latestFailure,
  recurringErrorMessage,
} from '../utils';
import type { RecurringInvoice } from '@bigcapital/sdk-ts';
import {
  AppToaster,
  Can,
  DetailItem,
  DetailsMenu,
  DrawerActionsBar,
  DrawerBody,
  DrawerHeaderContent,
  DrawerLoading,
  Icon,
} from '@/components';
import { AbilitySubject, SaleInvoiceAction } from '@/constants/abilityOption';
import { DialogsName } from '@/constants/dialogs';
import { DRAWERS } from '@/constants/drawers';
import {
  useDeleteRecurringInvoice,
  usePauseRecurringInvoice,
  useRecurringGeneratedInvoices,
  useRecurringInvoice,
  useResumeRecurringInvoice,
  useRunRecurringInvoiceNow,
} from '@/hooks/query';
import { useDialogActions, useDrawerActions } from '@/hooks/state';
import { formattedAmount } from '@/utils';

const sentenceCase = css`
  margin-top: 18px;

  .detail-item__content {
    text-transform: none;
  }
`;

const showDate = (date: string | null | undefined) =>
  date ? moment(date).format('D MMM YYYY') : '—';

export function RecurringInvoiceDrawerContent({
  profileId,
}: {
  profileId: number | undefined;
}) {
  const { data: profile, isLoading } = useRecurringInvoice(profileId);

  return (
    <DrawerLoading loading={isLoading}>
      <DrawerHeaderContent
        name={DRAWERS.RECURRING_INVOICE_DETAILS}
        title={
          profile
            ? `Recurring invoice for ${profile.customer?.displayName ?? 'customer'}`
            : 'Recurring invoice'
        }
      />
      <DrawerBody>
        {profile && (
          <>
            <RecurringInvoiceActionsBar profile={profile} />
            <div style={{ padding: '20px 24px' }}>
              <FailureCallout profile={profile} />
              <ScheduleDetails profile={profile} />
              <Lines profile={profile} />
              <GeneratedInvoices profile={profile} />
            </div>
          </>
        )}
      </DrawerBody>
    </DrawerLoading>
  );
}

function RecurringInvoiceActionsBar({
  profile,
}: {
  profile: RecurringInvoice;
}) {
  const { openDialog } = useDialogActions();
  const { closeDrawer } = useDrawerActions();
  const history = useHistory();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const pause = usePauseRecurringInvoice();
  const resume = useResumeRecurringInvoice();
  const runNow = useRunRecurringInvoiceNow();
  const remove = useDeleteRecurringInvoice();

  const failed = (error: unknown) =>
    AppToaster.show({
      message: recurringErrorMessage(error),
      intent: Intent.DANGER,
    });

  const handlePause = () =>
    pause
      .mutateAsync(profile.id)
      .then(() =>
        AppToaster.show({
          message:
            'The recurring invoice is paused. No invoices will be made until you resume it.',
          intent: Intent.SUCCESS,
        }),
      )
      .catch(failed);

  const handleResume = () =>
    resume
      .mutateAsync(profile.id)
      .then((resumed) =>
        AppToaster.show({
          message: resumed?.nextOccurrenceDate
            ? `Resumed. The next invoice is made on ${showDate(resumed.nextOccurrenceDate)}; missed dates are skipped.`
            : 'Resumed.',
          intent: Intent.SUCCESS,
        }),
      )
      .catch(failed);

  const handleRunNow = () =>
    runNow
      .mutateAsync(profile.id)
      .then((occurrence) =>
        occurrence?.status === 'failed'
          ? AppToaster.show({
              message: `It failed again: ${occurrence.failureReason ?? 'see the failure below'}`,
              intent: Intent.WARNING,
            })
          : AppToaster.show({
              message: 'The invoice has been made.',
              intent: Intent.SUCCESS,
            }),
      )
      .catch(failed);

  const handleDelete = () =>
    remove
      .mutateAsync(profile.id)
      .then(() => {
        setConfirmDelete(false);
        closeDrawer(DRAWERS.RECURRING_INVOICE_DETAILS);
        history.replace('/recurring-invoices');
        AppToaster.show({
          message:
            'The recurring invoice has been deleted. The invoices it made are kept.',
          intent: Intent.SUCCESS,
        });
      })
      .catch((error) => {
        setConfirmDelete(false);
        failed(error);
      });

  return (
    <DrawerActionsBar>
      <NavbarGroup>
        <Can I={SaleInvoiceAction.Edit} a={AbilitySubject.Invoice}>
          <Button
            className={Classes.MINIMAL}
            icon={<Icon icon="pen-18" />}
            text={'Edit schedule'}
            onClick={() =>
              openDialog(DialogsName.RecurringInvoice, {
                mode: 'edit',
                profileId: profile.id,
              })
            }
          />
          <Button
            className={Classes.MINIMAL}
            icon={'th-list'}
            text={'Edit lines'}
            onClick={() => {
              closeDrawer(DRAWERS.RECURRING_INVOICE_DETAILS);
              history.push(`/recurring-invoices/${profile.id}/edit`);
            }}
          />
          <NavbarDivider />
          {profile.status === 'active' && (
            <Button
              className={Classes.MINIMAL}
              icon={'pause'}
              text={'Pause'}
              loading={pause.isPending}
              onClick={handlePause}
            />
          )}
          {profile.status === 'paused' && (
            <Button
              className={Classes.MINIMAL}
              icon={'play'}
              text={'Resume'}
              loading={resume.isPending}
              onClick={handleResume}
            />
          )}
        </Can>
        {hasFailedOccurrence(profile) && (
          <Can I={SaleInvoiceAction.Create} a={AbilitySubject.Invoice}>
            <Button
              className={Classes.MINIMAL}
              icon={'refresh'}
              text={'Run now'}
              loading={runNow.isPending}
              onClick={handleRunNow}
            />
          </Can>
        )}
        <Can I={SaleInvoiceAction.Delete} a={AbilitySubject.Invoice}>
          <NavbarDivider />
          <Button
            className={Classes.MINIMAL}
            icon={<Icon icon={'trash-16'} iconSize={16} />}
            text={'Delete'}
            intent={Intent.DANGER}
            onClick={() => setConfirmDelete(true)}
          />
        </Can>
      </NavbarGroup>

      <Alert
        isOpen={confirmDelete}
        cancelButtonText={'Cancel'}
        confirmButtonText={'Delete'}
        icon={'trash'}
        intent={Intent.DANGER}
        loading={remove.isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
      >
        <p>
          Delete this recurring invoice? No more invoices will be made from it.
          The {profile.invoicesMade} invoice
          {profile.invoicesMade === 1 ? '' : 's'} it has already made are kept.
        </p>
      </Alert>
    </DrawerActionsBar>
  );
}

function FailureCallout({ profile }: { profile: RecurringInvoice }) {
  const failure = latestFailure(profile);
  if (!failure) return null;
  return (
    <Callout
      intent={Intent.WARNING}
      title={`The invoice for ${showDate(failure.occurrenceDate)} couldn't be made`}
      style={{ marginBottom: 20 }}
    >
      <p>{failure.failureReason ?? 'No reason was recorded.'}</p>
      <p className={Classes.TEXT_MUTED} style={{ marginBottom: 0 }}>
        {profile.status === 'paused'
          ? 'The recurring invoice is paused. Fix the problem, then use Run now to make this invoice, or Resume to carry on from the next date without it.'
          : 'Fix the problem, then use Run now to make this invoice.'}
      </p>
    </Callout>
  );
}

function ScheduleDetails({ profile }: { profile: RecurringInvoice }) {
  return (
    <div style={{ marginBottom: 24 }}>
      <DetailsMenu>
        <DetailItem label={'Each invoice'}>
          <h3 className="big-number" style={{ margin: 0 }}>
            {formattedAmount(profileAmount(profile), profile.currencyCode)}
          </h3>
        </DetailItem>
        <DetailItem label={''}>
          <RecurringStatusTag status={profile.status} />
        </DetailItem>
      </DetailsMenu>

      {/* These read as sentences, so they keep sentence case rather than the
          details list's default capitalisation. */}
      <div className={sentenceCase}>
        <DetailsMenu direction={'horizantal'} minLabelSize={'180px'}>
          <DetailItem label={'Customer'}>
            {profile.customer?.displayName}
          </DetailItem>
          <DetailItem label={'Repeats'}>
            {describeSchedule(profile.unit, profile.interval)}, from{' '}
            {showDate(profile.startDate)}
          </DetailItem>
          <DetailItem label={'Ends'}>
            {describeEnd(profile.endDate, profile.invoicesLimit, showDate)}
          </DetailItem>
          <DetailItem label={'Next invoice'}>
            {profile.status === 'finished'
              ? 'None, it has finished'
              : profile.status === 'paused'
                ? 'None while paused'
                : `${showDate(profile.nextOccurrenceDate)} at 06:00`}
          </DetailItem>
          <DetailItem label={'Each invoice is'}>
            {ACTION_TEXT[profile.action]}
          </DetailItem>
          <DetailItem label={'Payment terms'}>
            {describeDueDays(profile.dueDays)}
          </DetailItem>
          <DetailItem label={'Invoices made'}>
            {profile.invoicesMade}
          </DetailItem>
        </DetailsMenu>
      </div>
    </div>
  );
}

function Lines({ profile }: { profile: RecurringInvoice }) {
  const entries = [...(profile.entries ?? [])].sort(
    (a, b) => (a.index ?? 0) - (b.index ?? 0),
  );
  return (
    <div style={{ marginBottom: 24 }}>
      <H5>Lines</H5>
      <HTMLTable compact striped style={{ width: '100%' }}>
        <thead>
          <tr>
            <th>Item</th>
            <th style={{ textAlign: 'right' }}>Quantity</th>
            <th style={{ textAlign: 'right' }}>Rate</th>
            <th style={{ textAlign: 'right' }}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id}>
              <td>
                {entry.item?.name ?? `Item ${entry.itemId}`}
                {entry.description && (
                  <div className={Classes.TEXT_MUTED}>{entry.description}</div>
                )}
              </td>
              <td style={{ textAlign: 'right' }}>{entry.quantity}</td>
              <td style={{ textAlign: 'right' }}>
                {formattedAmount(entry.rate, profile.currencyCode)}
              </td>
              <td style={{ textAlign: 'right' }}>
                {formattedAmount(
                  entry.total ?? entry.amount ?? entry.quantity * entry.rate,
                  profile.currencyCode,
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </HTMLTable>
    </div>
  );
}

function GeneratedInvoices({ profile }: { profile: RecurringInvoice }) {
  const { data: invoices, isLoading } = useRecurringGeneratedInvoices(
    profile.id,
  );
  const { openDrawer } = useDrawerActions();
  const failures = (profile.occurrences ?? []).filter(
    (each) => each.status === 'failed',
  );

  return (
    <div>
      <H5>Invoices made</H5>
      {!isLoading && !invoices?.length && !failures.length ? (
        <p className={Classes.TEXT_MUTED}>
          None yet. The first is made on {showDate(profile.nextOccurrenceDate)}.
        </p>
      ) : (
        <HTMLTable compact striped interactive style={{ width: '100%' }}>
          <thead>
            <tr>
              <th>Date</th>
              <th>Invoice</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {failures.map((failure) => (
              <tr key={`failed-${failure.id}`}>
                <td>{showDate(failure.occurrenceDate)}</td>
                <td className={Classes.TEXT_MUTED}>Not made</td>
                <td>
                  <Tag minimal intent={Intent.DANGER}>
                    Failed
                  </Tag>
                </td>
              </tr>
            ))}
            {(invoices ?? []).map((invoice) => (
              <tr
                key={invoice.id}
                onClick={() =>
                  openDrawer(DRAWERS.INVOICE_DETAILS, {
                    invoiceId: invoice.id,
                  })
                }
                style={{ cursor: 'pointer' }}
              >
                <td>{showDate(invoice.invoiceDate)}</td>
                <td>{invoice.invoiceNo}</td>
                <td>
                  {invoice.deliveredAt ? (
                    <Tag minimal intent={Intent.PRIMARY}>
                      Posted
                    </Tag>
                  ) : (
                    <Tag minimal>Draft</Tag>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </HTMLTable>
      )}
    </div>
  );
}
