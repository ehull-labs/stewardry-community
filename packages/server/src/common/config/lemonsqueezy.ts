import { registerAs } from '@nestjs/config';
import { configured } from './configured';

export default registerAs('lemonsqueezy', () => ({
  apiKey: configured(process.env.LEMONSQUEEZY_API_KEY),
  storeId: configured(process.env.LEMONSQUEEZY_STORE_ID),
  webhookSecret: configured(process.env.LEMONSQUEEZY_WEBHOOK_SECRET),
}));
