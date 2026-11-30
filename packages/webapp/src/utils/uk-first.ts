/**
 * Moves the British choices to the top of an option list, keeping the
 * order of everything else. Stewardry is UK-first, so the United Kingdom,
 * pounds sterling and UK formats lead every dropdown that offers them.
 */
export function ukFirst<T>(
  items: readonly T[],
  isUk: (item: T) => boolean,
): T[] {
  const uk: T[] = [];
  const rest: T[] = [];
  for (const item of items) {
    (isUk(item) ? uk : rest).push(item);
  }
  return [...uk, ...rest];
}

export const UK_COUNTRY_CODE = 'GB';
export const UK_CURRENCY_CODE = 'GBP';
