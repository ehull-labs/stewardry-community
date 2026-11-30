/**
 * Recognizes the duplicate key error MySQL raises when a unique index is hit.
 * @param {unknown} error - The error thrown by the insert.
 * @returns {boolean}
 */
export const isDuplicateKeyError = (error: unknown): boolean => {
  const candidates = [error, (error as any)?.nativeError];

  return candidates.some(
    (candidate: any) =>
      candidate?.code === 'ER_DUP_ENTRY' || candidate?.errno === 1062,
  );
};
