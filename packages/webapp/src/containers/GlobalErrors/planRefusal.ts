/**
 * The refusals a plan can cause, and the message each one shows. Pure, so the
 * mapping is testable without a store or a browser.
 *
 * `used` in a limit refusal is deliberately left behind: it can pass `max`
 * after a downgrade, and "4 of 1" reads as a bug.
 */
const PLAN_REFUSAL_CODES = [
  'PLAN_LIMIT_REACHED',
  'FEATURE_NOT_IN_PLAN',
  'APP_NOT_ENTITLED',
] as const;

const LIMITS_WITH_MESSAGE = [
  'invoices_per_month',
  'bills_per_month',
  'bank_accounts',
  'members',
];

const FEATURES_WITH_MESSAGE = [
  'multi_currency',
  'inventory',
  'branches',
  'warehouses',
  'bank_feeds',
  'api',
];

export type PlanRefusalCode = (typeof PLAN_REFUSAL_CODES)[number];

export interface PlanRefusal {
  code: PlanRefusalCode;
  messageKey: string;
  messageParams: { max?: number };
}

type Payload = { limit?: unknown; max?: unknown; feature?: unknown };

const isPlanRefusalCode = (code: unknown): code is PlanRefusalCode =>
  PLAN_REFUSAL_CODES.includes(code as PlanRefusalCode);

const toRefusal = (code: PlanRefusalCode, payload?: Payload): PlanRefusal => {
  const { limit, max, feature } = payload ?? {};

  if (code === 'APP_NOT_ENTITLED') {
    return { code, messageKey: 'plan_refusal.app', messageParams: {} };
  }
  if (code === 'FEATURE_NOT_IN_PLAN') {
    const name = FEATURES_WITH_MESSAGE.includes(feature as string)
      ? feature
      : 'generic';
    return {
      code,
      messageKey: `plan_refusal.feature.${name}`,
      messageParams: {},
    };
  }
  if (
    LIMITS_WITH_MESSAGE.includes(limit as string) &&
    typeof max === 'number'
  ) {
    return {
      code,
      messageKey: `plan_refusal.limit.${limit}`,
      messageParams: { max },
    };
  }
  return {
    code,
    messageKey: 'plan_refusal.limit.generic',
    messageParams: {},
  };
};

/**
 * The plan refusal in a 403 body, in either error form the API uses.
 */
export function planRefusalFromError(data: unknown): PlanRefusal | null {
  const { errors, error } = (data ?? {}) as {
    errors?: Array<{ type?: unknown; payload?: Payload }>;
    error?: unknown;
  };
  const found = Array.isArray(errors)
    ? errors.find((item) => isPlanRefusalCode(item?.type))
    : undefined;

  if (found) {
    return toRefusal(found.type as PlanRefusalCode, found.payload);
  }
  return isPlanRefusalCode(error) ? toRefusal(error) : null;
}

/**
 * The first plan refusal in a bulk invite's answer, which is a 200 that lists
 * what failed rather than a 403.
 */
export function planRefusalFromBulkInvites(
  result: unknown,
): PlanRefusal | null {
  const failed = (
    result as {
      failed_invites?: Array<{ code?: unknown; payload?: Payload }>;
    }
  )?.failed_invites;
  const found = Array.isArray(failed)
    ? failed.find((invite) => isPlanRefusalCode(invite?.code))
    : undefined;

  return found ? toRefusal(found.code as PlanRefusalCode, found.payload) : null;
}

/**
 * The global-error state a 403 raises. Shared by the two request paths, which
 * must agree on it.
 */
export function forbiddenGlobalErrors(data: unknown) {
  const planRefusal = planRefusalFromError(data);

  return planRefusal
    ? { planRefusal }
    : { access_denied: { message: (data as { message?: string })?.message } };
}
