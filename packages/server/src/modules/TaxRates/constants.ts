export const ERRORS = {
  TAX_RATE_NOT_FOUND: 'TAX_RATE_NOT_FOUND',
  TAX_CODE_NOT_UNIQUE: 'TAX_CODE_NOT_UNIQUE',
  ITEM_ENTRY_TAX_RATE_CODE_NOT_FOUND: 'ITEM_ENTRY_TAX_RATE_CODE_NOT_FOUND',
  ITEM_ENTRY_TAX_RATE_ID_NOT_FOUND: 'ITEM_ENTRY_TAX_RATE_ID_NOT_FOUND',
  TAX_RATE_ALREADY_ACTIVE: 'TAX_RATE_ALREADY_ACTIVE',
  TAX_RATE_ALREADY_INACTIVE: 'TAX_RATE_ALREADY_INACTIVE',
  TAX_CODE_LOCKED: 'TAX_CODE_LOCKED',
};

/**
 * The code of the tax rate that marks a line as outside the scope of VAT, such
 * as the seeded UK "Outside the scope of VAT" rate. The VAT return recognises
 * the rate by this code, so a rate carrying it cannot have its code changed.
 */
export const OUTSIDE_THE_SCOPE_OF_VAT_CODE = 'VAT-OUTSIDE-SCOPE';
