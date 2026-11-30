import { Injectable, Scope } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import stripe from 'stripe';

/**
 * The platform's Stripe client. Businesses connect their own Standard Stripe
 * accounts to it: card payments are direct charges on the business's account,
 * and Stewardry never holds the money.
 */
@Injectable({ scope: Scope.DEFAULT })
export class StripePaymentService {
  public stripe: stripe;

  constructor(private readonly config: ConfigService) {
    const secretKey = this.config.get('stripePayment.secretKey');
    this.stripe = new stripe(secretKey, {
      apiVersion: '2024-06-20',
    });
  }

  /**
   * Creates a Standard connected account for a business. Its metadata names
   * the organisation, so account.updated webhooks can find their way back.
   */
  public createAccount(organizationId: string) {
    return this.stripe.accounts.create({
      type: 'standard',
      metadata: { organizationId },
    });
  }

  /**
   * A Stripe-hosted onboarding link for the given account.
   */
  public createAccountLink(
    accountId: string,
    returnUrl: string,
    refreshUrl: string,
  ) {
    return this.stripe.accountLinks.create({
      account: accountId,
      return_url: returnUrl,
      refresh_url: refreshUrl,
      type: 'account_onboarding',
    });
  }

  public retrieveAccount(accountId: string) {
    return this.stripe.accounts.retrieve(accountId);
  }
}
