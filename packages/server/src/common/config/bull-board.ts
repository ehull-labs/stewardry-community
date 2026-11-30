import { registerAs } from '@nestjs/config';
import { configured } from './configured';
import { parseBoolean } from '@/utils/parse-boolean';

export default registerAs('bullBoard', () => ({
  enabled: parseBoolean<boolean>(process.env.BULL_BOARD_ENABLED, false),
  username: configured(process.env.BULL_BOARD_USERNAME),
  password: configured(process.env.BULL_BOARD_PASSWORD),
}));
