import { registerAs } from '@nestjs/config';
import { configured } from './configured';

export default registerAs('mail', () => ({
  host: configured(process.env.MAIL_HOST),
  username: configured(process.env.MAIL_USERNAME),
  password: configured(process.env.MAIL_PASSWORD),
  port: parseInt(configured(process.env.MAIL_PORT), 10),
  secure: process.env.MAIL_SECURE === 'true',
  from: {
    name: configured(process.env.MAIL_FROM_NAME),
    address: configured(process.env.MAIL_FROM_ADDRESS),
  },
  /**
   * The password Postmark's bounce webhook must send (HTTP Basic auth). Unset
   * means the webhook is off, e.g. an install sending through its own SMTP.
   */
  postmarkWebhookToken: configured(process.env.POSTMARK_WEBHOOK_TOKEN),
}));
