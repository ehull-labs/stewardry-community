import {
  BusinessType,
  usesSelfAssessment,
} from '@/modules/Organization/BusinessType';

export type AccountingBasis = 'cash' | 'accrual';

/**
 * The accounting basis a new organisation starts on: cash for a sole trader
 * or partnership, accrual for a company, an LLP or no business type. Seeded
 * once at build; changing the type later never touches it (ADR 0005).
 * @param {BusinessType | null | undefined} businessType
 * @returns {AccountingBasis}
 */
export const accountingBasisFor = (
  businessType: BusinessType | null | undefined,
): AccountingBasis => (usesSelfAssessment(businessType) ? 'cash' : 'accrual');
