import { registerAs } from '@nestjs/config';
import { configured } from './configured';

/**
 * Where archived organisations' dumps are kept. `dir` wins when set;
 * otherwise dumps go to `S3_BUCKET`. With neither, archiving refuses.
 */
export default registerAs('organizationArchive', () => ({
  dir: configured(process.env.ORGANIZATION_ARCHIVE_DIR),
}));
