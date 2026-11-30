import {
  DELIVERY_BACKOFF_DELAY,
  DELIVERY_REMOVE_ON_COMPLETE,
  DELIVERY_REMOVE_ON_FAIL,
  DELIVERY_TIMEOUT,
  MAX_DELIVERY_ATTEMPTS,
} from '@/modules/Webhooks/Webhooks.constants';

export const BillingEventQueue = 'BillingEventQueue';
export const BillingEventJob = 'BillingEventJob';

/** Same retry policy as tenant webhooks: 6 attempts, exponential from 5s. */
export const BILLING_EVENT_JOB_OPTIONS = {
  attempts: MAX_DELIVERY_ATTEMPTS,
  backoff: { type: 'exponential', delay: DELIVERY_BACKOFF_DELAY },
  removeOnComplete: DELIVERY_REMOVE_ON_COMPLETE,
  removeOnFail: DELIVERY_REMOVE_ON_FAIL,
};

export const BILLING_EVENT_TIMEOUT = DELIVERY_TIMEOUT;

/** Headers every billing event carries. */
export const BILLING_EVENT_HEADERS = {
  Event: 'X-Billing-Event',
  Delivery: 'X-Billing-Delivery',
  Organization: 'X-Billing-Organization',
  Timestamp: 'X-Billing-Timestamp',
  Signature: 'X-Billing-Signature',
} as const;

/** The events the core sends the billing service. */
export const BILLING_EVENTS = {
  OrganizationCreated: 'organization.created',
  OrganizationDeleted: 'organization.deleted',
  OrganizationArchived: 'organization.archived',
  OrganizationRestored: 'organization.restored',
  MemberJoined: 'member.joined',
  MemberLeft: 'member.left',
  MemberRoleChanged: 'member.role_changed',
  AppInstalled: 'app.installed',
  AppUninstalled: 'app.uninstalled',
  CompanyProfileChanged: 'company_profile.changed',
} as const;

export type BillingEventType =
  (typeof BILLING_EVENTS)[keyof typeof BILLING_EVENTS];
