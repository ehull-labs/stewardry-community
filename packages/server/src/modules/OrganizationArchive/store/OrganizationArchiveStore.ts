/** Where organisation dumps are kept. */
export interface OrganizationArchiveStore {
  /** Stores a local file under `key`, whole or not at all. */
  put(key: string, filePath: string): Promise<void>;
  /** Copies the object at `key` to a local file. */
  download(key: string, filePath: string): Promise<void>;
  /** Removes the object at `key`, if it is there. */
  delete(key: string): Promise<void>;
}
