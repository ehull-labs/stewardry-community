import * as fs from 'fs/promises';
import * as path from 'path';
import { OrganizationArchiveStore } from './OrganizationArchiveStore';

/** Keeps dumps in a directory, for instances without object storage. */
export class FilesystemArchiveStore implements OrganizationArchiveStore {
  constructor(private readonly directory: string) {}

  async put(key: string, filePath: string): Promise<void> {
    const target = this.pathOf(key);
    const partial = `${target}.part`;

    await fs.mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
    try {
      await fs.copyFile(filePath, partial);
      await fs.chmod(partial, 0o600);

      const handle = await fs.open(partial, 'r+');
      try {
        await handle.sync();
      } finally {
        await handle.close();
      }
      await fs.rename(partial, target);
    } catch (error) {
      await fs.rm(partial, { force: true });
      throw error;
    }
  }

  async download(key: string, filePath: string): Promise<void> {
    await fs.copyFile(this.pathOf(key), filePath);
  }

  async delete(key: string): Promise<void> {
    await fs.rm(this.pathOf(key), { force: true });
  }

  private pathOf(key: string): string {
    const root = path.resolve(this.directory);
    const target = path.resolve(root, key);

    if (!target.startsWith(`${root}${path.sep}`)) {
      throw new Error(`Archive key ${key} is outside the archive directory.`);
    }
    return target;
  }
}
