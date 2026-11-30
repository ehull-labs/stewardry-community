import { registerAs } from '@nestjs/config';
import { configured } from './configured';

export default registerAs('s3', () => ({
  region: configured(process.env.S3_REGION) || 'US',
  accessKeyId: configured(process.env.S3_ACCESS_KEY_ID),
  secretAccessKey: configured(process.env.S3_SECRET_ACCESS_KEY),
  endpoint: configured(process.env.S3_ENDPOINT),
  bucket: configured(process.env.S3_BUCKET),
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
}));
