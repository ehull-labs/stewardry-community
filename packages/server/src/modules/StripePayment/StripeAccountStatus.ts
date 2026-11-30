import type Stripe from 'stripe';

/**
 * Whether a connected account can take payments and pay out, as Stripe says.
 * Stored on the integration so the invoice form only offers Stripe once the
 * business has finished onboarding, and stops offering it if Stripe pauses
 * the account.
 */
export const stripeAccountStatus = (
  account: Pick<Stripe.Account, 'charges_enabled' | 'payouts_enabled'>,
) => ({
  paymentEnabled: Boolean(account.charges_enabled),
  payoutEnabled: Boolean(account.payouts_enabled),
  active: Boolean(account.charges_enabled),
});
