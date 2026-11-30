import { registerAs } from '@nestjs/config';
import { configured } from './configured';

export default registerAs('auth', () => ({
  resetPasswordSeconds: parseInt(
    configured(process.env.RESET_PASSWORD_SECONDS) ?? '3600',
    10,
  ),
  totpEncryptionKey: configured(process.env.TOTP_ENCRYPTION_KEY),
}));
