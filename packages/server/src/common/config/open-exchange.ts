import { registerAs } from '@nestjs/config';
import { configured } from './configured';

export default registerAs('openExchange', () => ({
  appId: configured(process.env.OPEN_EXCHANGE_RATE_APP_ID),
}));
