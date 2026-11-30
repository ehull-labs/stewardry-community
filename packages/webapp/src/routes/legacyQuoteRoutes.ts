/**
 * Estimates became quotes (GLOSSARY.md): their pages moved from `/estimates/…`
 * to `/quotes/…`, and the quote preferences from `/preferences/estimates` to
 * `/preferences/quotes`. Old links and bookmarks still open the same page.
 */
const LEGACY_QUOTE_PATHS: Array<[RegExp, string]> = [
  [/^\/estimates(?=\/|$)/, '/quotes'],
  [/^\/preferences\/estimates(?=\/|$)/, '/preferences/quotes'],
];

/** The paths the redirect listens on, for a router `<Route path>`. */
export const LEGACY_QUOTE_ROUTE_PATHS = [
  '/estimates',
  '/preferences/estimates',
];

interface LegacyLocation {
  pathname: string;
  search?: string;
  hash?: string;
}

/**
 * The `/quotes/…` URL an old `/estimates/…` URL now lives at, keeping its ids,
 * query and hash; or null when the path is not an old estimates path.
 * @param {LegacyLocation} location
 * @returns {string | null}
 */
export const legacyQuotePathFor = ({
  pathname,
  search = '',
  hash = '',
}: LegacyLocation): string | null => {
  for (const [pattern, replacement] of LEGACY_QUOTE_PATHS) {
    if (pattern.test(pathname)) {
      return `${pathname.replace(pattern, replacement)}${search}${hash}`;
    }
  }
  return null;
};
