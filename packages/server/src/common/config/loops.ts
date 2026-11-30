import { registerAs } from '@nestjs/config';
import { configured } from './configured';

export default registerAs('loops', () => ({
  apiKey: configured(process.env.LOOPS_API_KEY),
}));
