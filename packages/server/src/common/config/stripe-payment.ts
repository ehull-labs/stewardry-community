import { registerAs } from '@nestjs/config';
import { configured } from './configured';

export default registerAs('stripePayment', () => ({
  secretKey: configured(process.env.STRIPE_PAYMENT_SECRET_KEY),
  publishableKey: configured(process.env.STRIPE_PAYMENT_PUBLISHABLE_KEY),
  webhooksSecret: configured(process.env.STRIPE_PAYMENT_WEBHOOKS_SECRET),
}));
