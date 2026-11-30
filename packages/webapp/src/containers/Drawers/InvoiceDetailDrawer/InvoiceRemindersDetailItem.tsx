import { Intent, Switch } from '@blueprintjs/core';
import React from 'react';
import intl from 'react-intl-universal';
import styled from 'styled-components';
import { useInvoiceDetailDrawerContext } from './InvoiceDetailDrawerProvider';
import { AppToaster, Can, DetailItem } from '@/components';
import { AbilitySubject, SaleInvoiceAction } from '@/constants/abilityOption';
import { useSetInvoiceRemindersMuted } from '@/hooks/query';

interface InvoiceReminderFields {
  isDelivered?: boolean;
  remindersMuted?: boolean;
  remindersSent?: number;
  lastReminderOnFormatted?: string;
}

/**
 * The invoice's overdue reminders (#119): how many went and when the last
 * did, and a switch to mute them for this invoice. Drafts get none.
 */
export function InvoiceRemindersDetailItem() {
  const { invoice } = useInvoiceDetailDrawerContext();
  const { mutateAsync: setMuted, isPending } = useSetInvoiceRemindersMuted();
  const fields = (invoice ?? {}) as InvoiceReminderFields;

  if (!invoice || !fields.isDelivered) return null;

  const sent = fields.remindersSent ?? 0;
  const muted = Boolean(fields.remindersMuted);

  const handleChange = (event: React.FormEvent<HTMLInputElement>) => {
    const next = event.currentTarget.checked;
    setMuted([invoice.id, next])
      .then(() => {
        AppToaster.show({
          message: intl.get(
            next
              ? 'invoice.details.reminders.muted_message'
              : 'invoice.details.reminders.unmuted_message',
          ),
          intent: Intent.SUCCESS,
        });
      })
      .catch(() => undefined);
  };

  return (
    <DetailItem label={intl.get('invoice.details.reminders')}>
      <RemindersSummary>
        {sent > 0
          ? intl.get('invoice.details.reminders.sent', {
              count: sent,
              date: fields.lastReminderOnFormatted,
            })
          : intl.get('invoice.details.reminders.none_sent')}
      </RemindersSummary>
      <Can I={SaleInvoiceAction.Edit} a={AbilitySubject.Invoice}>
        <Switch
          checked={muted}
          disabled={isPending}
          onChange={handleChange}
          label={intl.get('invoice.details.reminders.mute')}
          alignIndicator={'right'}
          inline={true}
        />
      </Can>
    </DetailItem>
  );
}

const RemindersSummary = styled.span`
  margin-right: 12px;
  text-transform: none;
`;
