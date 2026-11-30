import { registerAs } from '@nestjs/config';
import { configured } from './configured';

export default registerAs('plaid', () => ({
  env: configured(process.env.PLAID_ENV) || 'sandbox',
  clientId: configured(process.env.PLAID_CLIENT_ID),
  secret: configured(process.env.PLAID_SECRET),
  linkWebhook: configured(process.env.PLAID_LINK_WEBHOOK),
}));
