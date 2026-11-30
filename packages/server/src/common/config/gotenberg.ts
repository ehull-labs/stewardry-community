import { registerAs } from '@nestjs/config';
import { configured } from './configured';

export default registerAs('gotenberg', () => ({
  url: configured(process.env.GOTENBERG_URL),
  docsUrl: configured(process.env.GOTENBERG_DOCS_URL),
}));
