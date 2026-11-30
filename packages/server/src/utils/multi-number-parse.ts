const validGrouping = (integerPart: string, sep: string): boolean =>
  integerPart.split(sep).reduce<boolean>((acc, group, idx) => {
    if (idx > 0) {
      return acc && group.length === 3;
    }

    return acc && group.length > 0;
  }, true);

/**
 * Normalizes the explicit money shapes accepted by imports before locale
 * separator parsing. CR/DR needs statement/account context, so accepting it
 * here would silently choose the wrong direction.
 */
const normalizeNumber = (value: string) => {
  let normalized = value.trim();
  let negative = false;

  if (/(?:CR|DR)\s*$/i.test(normalized)) {
    return undefined;
  }

  if (normalized.startsWith('(') && normalized.endsWith(')')) {
    negative = true;
    normalized = normalized.slice(1, -1).trim();
  }

  if (normalized.endsWith('-')) {
    if (negative) {
      return undefined;
    }
    negative = true;
    normalized = normalized.slice(0, -1).trim();
  }

  if (normalized.startsWith('-')) {
    if (negative) {
      return undefined;
    }
    negative = true;
    normalized = normalized.slice(1).trim();
  }

  if (normalized.startsWith('+')) {
    if (negative) {
      return undefined;
    }
    normalized = normalized.slice(1).trim();
  }

  normalized = normalized.replace(/^(?:[£$€¥]\s*|(?:GBP|USD|EUR|JPY)\s*)/i, '');

  if (!normalized || !/^[\d.,\s]+$/.test(normalized)) {
    return undefined;
  }

  return { number: normalized, negative };
};

export const multiNumberParse = (
  number: number | string,
  standardDecSep = '.',
) => {
  // if it's a number already, this is going to be easy...
  if (typeof number === 'number') {
    return number;
  }

  // check validity of parameters
  if (!number || typeof number !== 'string') {
    throw new TypeError('number must be a string');
  }

  if (typeof standardDecSep !== 'string' || standardDecSep.length !== 1) {
    throw new TypeError('standardDecSep must be a single character string');
  }

  const normalized = normalizeNumber(number);
  if (!normalized) {
    return Number.NaN;
  }
  const { number: stripped, negative } = normalized;

  // analyze separators
  const separators = (stripped.match(/[^\d]/g) ?? ([] as string[])).reduce<
    Record<string, { sep: string; cnt: number; lastIdx: number }>
  >((acc, sep, idx) => {
    const sepChr = `str_${sep.codePointAt(0)}`;
    const cnt = ((acc[sepChr] || {}).cnt || 0) + 1;

    return {
      ...acc,
      [sepChr]: {
        sep,
        cnt,
        lastIdx: idx,
      },
    };
  }, {});

  // check correctness of separators
  const sepKeys = Object.keys(separators);

  if (!sepKeys.length) {
    // no separator, that's easy-peasy
    return parseInt(stripped, 10) * (negative ? -1 : 1);
  }

  if (sepKeys.length > 2) {
    // there's more than 2 separators, that's wrong
    return Number.NaN;
  }

  if (sepKeys.length > 1) {
    // there's two separators, that's ok by now
    let sep1 = separators[sepKeys[0]];
    let sep2 = separators[sepKeys[1]];

    if (sep1.lastIdx > sep2.lastIdx) {
      // swap
      [sep1, sep2] = [sep2, sep1];
    }

    // if more than one separator appears more than once, that's wrong
    if (sep1.cnt > 1 && sep2.cnt > 1) {
      return Number.NaN;
    }

    // check if the last separator is the single one
    if (sep2.cnt > 1) {
      return Number.NaN;
    }

    // check the groupings
    const [integerPart] = stripped.split(sep2.sep);

    if (!validGrouping(integerPart, sep1.sep)) {
      return Number.NaN;
    }

    // ok, we got here! let's handle it
    return (
      parseFloat(stripped.split(sep1.sep).join('').replace(sep2.sep, '.')) *
      (negative ? -1 : 1)
    );
  }

  // ok, only one separator, which is nice
  const sep = separators[sepKeys[0]];

  if (sep.cnt > 1) {
    // there's more than one separator, which means it's integer
    // let's check the groupings
    if (!validGrouping(stripped, sep.sep)) {
      return Number.NaN;
    }

    // it's valid, let's return an integer
    return parseInt(stripped.split(sep.sep).join(''), 10) * (negative ? -1 : 1);
  }

  // just one separator, let's check last group
  const groups = stripped.split(sep.sep);

  if (groups[groups.length - 1].length === 3) {
    // ok, we're in ambiguous territory here

    if (sep.sep !== standardDecSep) {
      // it's an integer
      return (
        parseInt(stripped.split(sep.sep).join(''), 10) * (negative ? -1 : 1)
      );
    }
  }

  // well, it looks like it's a simple float
  return parseFloat(stripped.replace(sep.sep, '.')) * (negative ? -1 : 1);
};
