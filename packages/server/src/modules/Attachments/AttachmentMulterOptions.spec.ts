import { ServiceUnavailableException } from '@nestjs/common';
import { makeAttachmentMulterOptions } from './AttachmentMulterOptions';

describe('attachment upload storage options', () => {
  const s3Client = {} as any;
  const cls = {
    get: jest.fn(() => 'org_123'),
  } as any;

  const configService = (s3: Record<string, string | undefined>) =>
    ({
      get: jest.fn((key: string) => (key === 's3' ? s3 : undefined)),
    }) as any;

  it('does not initialise multer-s3 when attachment storage is unconfigured', () => {
    const options = makeAttachmentMulterOptions(
      configService({
        bucket: undefined,
        accessKeyId: undefined,
        secretAccessKey: undefined,
      }),
      s3Client,
      cls,
    );
    const cb = jest.fn();

    expect(options.storage).toBeUndefined();
    expect(options.fileFilter).toBeDefined();

    options.fileFilter({} as any, {} as any, cb);

    expect(cb).toHaveBeenCalledWith(
      expect.any(ServiceUnavailableException),
      false,
    );
    expect(cb.mock.calls[0][0].getResponse()).toMatchObject({
      errorType: 'ATTACHMENT_STORAGE_NOT_CONFIGURED',
    });
  });

  it('uses S3 storage when the required attachment storage keys are configured', () => {
    const options = makeAttachmentMulterOptions(
      configService({
        bucket: 'documents',
        accessKeyId: 'access',
        secretAccessKey: 'secret',
      }),
      s3Client,
      cls,
    );

    expect(options.fileFilter).toBeUndefined();
    expect(options.storage).toBeDefined();
  });

  it('stores every upload privately, never public-read', (done) => {
    const options = makeAttachmentMulterOptions(
      configService({
        bucket: 'documents',
        accessKeyId: 'access',
        secretAccessKey: 'secret',
      }),
      s3Client,
      cls,
    );

    (options.storage as any).getAcl({}, {}, (err: unknown, acl: string) => {
      expect(err).toBeNull();
      expect(acl).toBe('private');
      done();
    });
  });
});
