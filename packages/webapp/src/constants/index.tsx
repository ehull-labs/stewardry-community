export * from './accountTypes';
export * from './tableStyle';
export * from './features';
export * from './cellTypes';
export * from './classes';
export * from './cashflowOptions';

export const Align = {
  Left: 'left',
  Right: 'right',
  Center: 'center',
} as const;

/**
 * The alignment values themselves, so `Align` names a type as well as a value.
 * Table column definitions annotate their `align`/`sticky` fields with it.
 */
export type Align = (typeof Align)[keyof typeof Align];

/**
 * The published legal pages, on the marketing site rather than in the app.
 *
 * They are one document each for the site and the application, and a signed-out
 * person needs to read them before they have an account to read them from —
 * so they live where they can be reached without signing in. Named here rather
 * than written into a translated string, where a translator editing the
 * sentence around them could break the address without knowing.
 */
export const STEWARDRY_URL = 'https://stewardry.co.uk';
export const LEGAL_TERMS_URL = 'https://stewardry.co.uk/legal/terms';
export const LEGAL_PRIVACY_URL = 'https://stewardry.co.uk/legal/privacy';

/**
 * The public source of this application. The AGPL asks a network service to
 * offer everyone who uses it the source it runs, so the account menu links
 * here. A modified copy must point this at its own source.
 */
export const SOURCE_CODE_URL =
  'https://github.com/ehull-labs/stewardry-community';
