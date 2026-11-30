import { BillingEventType } from './BillingService.constants';

/**
 * One event, exactly as it is posted. Keys are snake_case on the wire; the
 * envelope is built here once and signed over its serialised bytes.
 */
export interface BillingEventEnvelope {
  /** Unique per event, and the same on every retry of it. */
  id: string;
  type: BillingEventType;
  /** ISO 8601, when the core recorded the event. */
  occurred_at: string;
  organization_id: string;
  data: Record<string, unknown>;
}

export interface BillingEventJobPayload {
  envelope: BillingEventEnvelope;
  /** Whoever caused the event. Absent when nobody did, as with a command. */
  userId?: number;
}
