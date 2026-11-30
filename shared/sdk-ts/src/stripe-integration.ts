import type { ApiFetcher } from './fetch-utils';

export const STRIPE_INTEGRATION_ROUTES = {
  CONNECT: '/api/stripe/connect',
  REFRESH: '/api/stripe/refresh',
} as const;

export interface ConnectStripeAccountResponse {
  /** Stripe-hosted onboarding URL to send the business to. */
  url: string;
}

export interface RefreshStripeAccountResponse {
  paymentEnabled: boolean;
  payoutEnabled: boolean;
}

/**
 * Connects (or resumes connecting) the business's own Stripe account and
 * returns the Stripe-hosted onboarding URL.
 */
export async function fetchConnectStripeAccount(
  fetcher: ApiFetcher,
): Promise<ConnectStripeAccountResponse> {
  const post = fetcher
    .path(STRIPE_INTEGRATION_ROUTES.CONNECT)
    .method('post')
    .create();
  const { data } = await post({} as never);
  return data as ConnectStripeAccountResponse;
}

/**
 * Reads from Stripe whether the connected account can take payments and pay
 * out, and stores it.
 */
export async function fetchRefreshStripeAccount(
  fetcher: ApiFetcher,
): Promise<RefreshStripeAccountResponse> {
  const post = fetcher
    .path(STRIPE_INTEGRATION_ROUTES.REFRESH)
    .method('post')
    .create();
  const { data } = await post({} as never);
  return data as RefreshStripeAccountResponse;
}
