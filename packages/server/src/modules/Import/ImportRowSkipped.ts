/**
 * Thrown by an importable's `importable()` to leave a row out of the import
 * without counting it as an error, e.g. a bank transaction already imported.
 */
export class ImportRowSkipped extends Error {
  constructor(
    public readonly reason: string,
    message?: string,
  ) {
    super(message || reason);
    this.name = 'ImportRowSkipped';
  }
}
