/**
 * Design tokens for every email the Stewardry app sends (the "Summary band"
 * design). The payroll and billing apps copy these values from the design
 * reference rather than importing this package.
 */
export const tokens = {
  petrol: '#123B5C',
  copper: '#B87333',
  ink: '#1C2127',
  muted: '#5B6670',
  faint: '#8A949C',
  rule: '#D7DDE2',
  page: '#F1F3F4',
  paper: '#FFFFFF',
  onBand: '#FFFFFF',
  serif: "'Noto Serif', Georgia, 'Times New Roman', serif",
  sans: "'Helvetica Neue', Helvetica, Arial, sans-serif",
  maxWidth: 560,
  cardRadius: 10,
  buttonRadius: 8,
} as const;

/** The default band and button colour for a business that never chose one. */
export const DEFAULT_BRAND_COLOR = tokens.petrol;

export const STEWARDRY_URL = 'https://stewardry.co.uk';
export const STEWARDRY_HELP_URL = 'https://stewardry.co.uk/about#get-in-touch';
export const STEWARDRY_LEGAL_LINE =
  'Budd and Todd Ltd, trading as Stewardry, 338 Hessle Road, Hull HU3 3SB. ' +
  'Company number 13766118, registered in England and Wales.';

/** Content ID of the Stewardry logo attached to every account email. */
export const STEWARDRY_LOGO_CID = 'stewardry_logo';
