import intl from 'react-intl-universal';

/**
 * How much a permission lets an app do, in a word or two, for the right-hand
 * column of the approval list.
 * @param {string} scope - The raw permission key, e.g. `accounts:read`.
 * @returns {string}
 */
export const getScopeLevel = (scope: string): string => {
  const access = scope.split(':')[1];
  if (access === 'read') return intl.get('marketplace.consent.level.read');
  if (access === 'write') return intl.get('marketplace.consent.level.write');
  return intl.get('marketplace.consent.level.manage');
};
