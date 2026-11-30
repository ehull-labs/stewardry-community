import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModuleOptions } from '@nestjs/platform-express';
import { S3Client } from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';
import * as multerS3 from 'multer-s3';
import { ClsService } from 'nestjs-cls';

type S3Config = {
  bucket?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
};

const missingAttachmentStorageKeys = (config: S3Config = {}) =>
  [
    !config.bucket && 'bucket',
    !config.accessKeyId && 'accessKeyId',
    !config.secretAccessKey && 'secretAccessKey',
  ].filter(Boolean) as string[];

export const makeAttachmentMulterOptions = (
  configService: ConfigService,
  s3: S3Client,
  cls: ClsService,
): MulterModuleOptions => {
  const config = configService.get<S3Config>('s3') ?? {};
  const missing = missingAttachmentStorageKeys(config);

  if (missing.length > 0) {
    return {
      fileFilter: (_req, _file, cb) => {
        cb(
          new ServiceUnavailableException({
            errorType: 'ATTACHMENT_STORAGE_NOT_CONFIGURED',
            message:
              'Attachment storage is not configured on this server. ' +
              `Missing S3 ${missing.join(', ')}.`,
          }),
          false,
        );
      },
    };
  }

  return {
    storage: multerS3({
      s3,
      bucket: config.bucket,
      contentType: multerS3.AUTO_CONTENT_TYPE,
      metadata: function (req, file, cb) {
        cb(null, { fieldName: file.fieldname });
      },
      key: function (req, file, cb) {
        const organizationId = cls.get<string>('organizationId');
        if (!organizationId) {
          return cb(
            new Error('Tenant context required for upload.'),
            undefined as any,
          );
        }
        cb(null, `${organizationId}/${randomUUID()}`);
      },
      // Attachments are receipts, bills and contracts: never readable by URL
      // alone. Every read goes through a short-lived presigned URL.
      acl: 'private',
    }),
  };
};
