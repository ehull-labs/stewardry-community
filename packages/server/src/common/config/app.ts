import { registerAs } from '@nestjs/config';
import { configured } from './configured';

export default registerAs('app', () => ({
  baseUrl: configured(process.env.BASE_URL),
}));
