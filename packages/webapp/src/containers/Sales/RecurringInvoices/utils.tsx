import { Intent, Tag } from '@blueprintjs/core';
import React from 'react';
import type {
  RecurringInvoice,
  RecurringInvoiceStatus,
} from '@bigcapital/sdk-ts';
import { DRAWERS } from '@/constants/drawers';
import { useDrawerActions } from '@/hooks/state';

/** The message of a failed recurring invoice request, for a toast. */
export function recurringErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  const data = (error as { data?: unknown })?.data as
    | { errors?: Array<{ message?: string }>; message?: string | string[] }
    | undefined;
  const first = data?.errors?.find((each) => each?.message)?.message;
  if (first) return first;
  if (Array.isArray(data?.message)) return data?.message[0] ?? fallback;
  if (typeof data?.message === 'string') return data.message;
  return fallback;
}

const STATUS: Record<RecurringInvoiceStatus, { text: string; intent: Intent }> =
  {
    active: { text: 'Active', intent: Intent.SUCCESS },
    paused: { text: 'Paused', intent: Intent.WARNING },
    finished: { text: 'Finished', intent: Intent.NONE },
  };

export function RecurringStatusTag({
  status,
}: {
  status: RecurringInvoiceStatus;
}) {
  const shown = STATUS[status] ?? STATUS.finished;
  return (
    <Tag minimal round intent={shown.intent}>
      {shown.text}
    </Tag>
  );
}

/** Whether "Run now" has a failed occurrence to try again. */
export function hasFailedOccurrence(profile: RecurringInvoice): boolean {
  return (profile.occurrences ?? []).some((each) => each.status === 'failed');
}

/** The newest failure, for the warning at the top of the drawer. */
export function latestFailure(profile: RecurringInvoice) {
  return (profile.occurrences ?? []).find((each) => each.status === 'failed');
}

export const ACTION_TEXT: Record<RecurringInvoice['action'], string> = {
  draft: 'Saved as draft',
  post: 'Posted',
  post_and_email: 'Posted and emailed',
};

/**
 * The badge on a generated invoice; it opens the recurring invoice that made
 * it. Nothing shows once that profile is deleted, since the link goes too.
 */
export function RecurringInvoiceBadge({
  profileId,
  style,
}: {
  profileId: number | null | undefined;
  style?: React.CSSProperties;
}) {
  const { openDrawer } = useDrawerActions();
  if (!profileId) return null;
  return (
    <Tag
      minimal
      round
      interactive
      icon={'repeat'}
      intent={Intent.PRIMARY}
      title={'Made by a recurring invoice. Open it.'}
      style={{ marginLeft: 6, ...style }}
      onClick={(event) => {
        event.stopPropagation();
        openDrawer(DRAWERS.RECURRING_INVOICE_DETAILS, { profileId });
      }}
    >
      Recurring
    </Tag>
  );
}
