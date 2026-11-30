export const InitialTaxRates = [
  {
    name: 'Tax Exempt',
    code: 'TAX-EXEMPT',
    description: 'Exempts goods or services from taxes.',
    rate: 0,
    active: 1,
  },
  {
    name: 'Tax on Purchases',
    code: 'TAX-PURCHASES',
    description: 'Fee added to the cost when you buy items.',
    rate: 0,
    active: 1,
  },
  {
    name: 'Tax on Sales',
    code: 'TAX-SALES',
    description: 'Fee added to the cost when you sell items.',
    rate: 0,
    active: 1,
  },
  {
    name: 'Sales Tax on Imports',
    code: 'TAX-IMPORTS',
    description: 'Fee added to the cost when you sale to another country.',
    rate: 0,
    active: 1,
  },
];

/**
 * UK VAT rates seeded for a new organisation located in Great Britain.
 */
export const UkVatRates = [
  {
    name: 'Standard rate',
    code: 'VAT-STANDARD',
    description: 'VAT at the standard rate of 20%.',
    rate: 20,
    active: 1,
  },
  {
    name: 'Reduced rate',
    code: 'VAT-REDUCED',
    description: 'VAT at the reduced rate of 5%.',
    rate: 5,
    active: 1,
  },
  {
    name: 'Zero rate',
    code: 'VAT-ZERO',
    description: 'Zero-rated goods or services: VAT applies at 0%.',
    rate: 0,
    active: 1,
  },
  {
    name: 'Exempt',
    code: 'VAT-EXEMPT',
    description: 'Goods or services exempt from VAT.',
    rate: 0,
    active: 1,
  },
  {
    name: 'Outside the scope of VAT',
    code: 'VAT-OUTSIDE-SCOPE',
    description: 'Goods or services outside the scope of UK VAT.',
    rate: 0,
    active: 1,
  },
];

/**
 * The tax rates a new organisation starts with, by its location.
 * @param {string} location - ISO 3166-1 alpha-2 code of the organisation,
 * which the build accepts in either case.
 */
export const initialTaxRatesFor = (location?: string | null) =>
  location?.toUpperCase() === 'GB' ? UkVatRates : InitialTaxRates;
