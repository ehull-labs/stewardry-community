import * as fs from 'fs';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { OrganizationArchiveStore } from './OrganizationArchiveStore';

/** Keeps dumps in the instance's S3 bucket. */
export class S3ArchiveStore implements OrganizationArchiveStore {
  constructor(
    private readonly client: S3Client,
    private readonly bucket: string,
  ) {}

  async put(key: string, filePath: string): Promise<void> {
    const { size } = await fs.promises.stat(filePath);

    const body = fs.createReadStream(filePath);

    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: body,
          ContentLength: size,
          ContentType: 'application/gzip',
        }),
      );
    } finally {
      // A refused upload leaves it unread, and the file is about to go.
      body.destroy();
    }
  }

  async download(key: string, filePath: string): Promise<void> {
    const { Body } = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    await pipeline(
      Body as Readable,
      fs.createWriteStream(filePath, { mode: 0o600 }),
    );
  }

  async delete(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }
}
