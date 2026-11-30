import { signWebhookPayload } from '@/modules/Webhooks/utils';
import { BILLING_EVENT_HEADERS } from './BillingService.constants';

/**
 * The headers that prove a call to the billing service came from this core,
 * signed over the given payload. See BILLING_SERVICE.md.
 */
export const billingSignatureHeaders = (
  secret: string,
  organizationId: string,
  payload: string,
) => {
  const timestamp = Math.floor(Date.now() / 1000);

  return {
    [BILLING_EVENT_HEADERS.Organization]: organizationId,
    [BILLING_EVENT_HEADERS.Timestamp]: String(timestamp),
    [BILLING_EVENT_HEADERS.Signature]: `sha256=${signWebhookPayload(secret, timestamp, payload)}`,
  };
};
