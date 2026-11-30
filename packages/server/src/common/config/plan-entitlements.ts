import { registerAs } from '@nestjs/config';
import { parseBoolean } from '@/utils/parse-boolean';
import { configured } from './configured';

/**
 * The limits an organisation with no plan record is held to while plans are
 * enforced: one member and nothing counted can be created. Strict on purpose,
 * because a missing record must never mean unlimited; a billing service sets
 * the record moments after an organisation is created.
 */
export const RESTRICTIVE_DEFAULT_LIMITS: Readonly<Record<string, number>> = {
  members: 1,
  invoices_per_month: 0,
  bills_per_month: 0,
  bank_accounts: 0,
};

/**
 * Reads `PLAN_DEFAULT_LIMITS`, a JSON object of limit name to a whole number
 * of at least zero, e.g. `{"members":1,"invoices_per_month":5}`. A name left
 * out is unlimited, so `{}` means no limits at all. Unset or invalid, the
 * restrictive default applies.
 */
export const parseDefaultLimits = (
  raw: string | undefined,
): { limits: Record<string, number>; invalid: boolean } => {
  const value = configured(raw);
  if (!value) {
    return { limits: { ...RESTRICTIVE_DEFAULT_LIMITS }, invalid: false };
  }
  try {
    const parsed = JSON.parse(value);
    const valid =
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      Object.values(parsed).every(
        (limit) => Number.isInteger(limit) && (limit as number) >= 0,
      );
    if (valid) {
      return { limits: { ...parsed }, invalid: false };
    }
  } catch {
    // Falls through to the restrictive default.
  }
  return { limits: { ...RESTRICTIVE_DEFAULT_LIMITS }, invalid: true };
};

/**
 * Whether plans limit what an organisation can use. Off by default, so an
 * instance without billing gives everyone everything.
 */
export default registerAs('planEntitlements', () => {
  const defaults = parseDefaultLimits(process.env.PLAN_DEFAULT_LIMITS);
  return {
    enforced: parseBoolean<boolean>(
      process.env.PLAN_ENTITLEMENTS_ENFORCED,
      false,
    ),
    defaultLimits: defaults.limits,
    defaultLimitsInvalid: defaults.invalid,
  };
});
