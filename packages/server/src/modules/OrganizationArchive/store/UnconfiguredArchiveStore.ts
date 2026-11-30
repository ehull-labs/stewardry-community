import { OrganizationArchiveStore } from './OrganizationArchiveStore';

/** Stands in when neither S3 nor a directory is configured. */
export class UnconfiguredArchiveStore implements OrganizationArchiveStore {
  async put(_key: string, _filePath: string): Promise<void> {
    throw this.notConfigured();
  }

  async download(_key: string, _filePath: string): Promise<void> {
    throw this.notConfigured();
  }

  async delete(_key: string): Promise<void> {
    throw this.notConfigured();
  }

  private notConfigured() {
    return new Error(
      'No archive storage is configured. Set ORGANIZATION_ARCHIVE_DIR or S3_BUCKET.',
    );
  }
}
