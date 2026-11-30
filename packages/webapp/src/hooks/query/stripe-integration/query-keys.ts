// Stripe connection uses mutations only; its status lives in the payment
// services state (see payment-services/query-keys).
export const stripeIntegrationKeys = {
  all: () => ['stripeIntegration'] as const,
};
