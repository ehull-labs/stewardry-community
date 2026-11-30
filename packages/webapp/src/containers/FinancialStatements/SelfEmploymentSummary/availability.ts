import { usesSelfAssessment } from '@/components/Organization/businessType';

/**
 * Whether an organisation has a self-employment summary: only sole traders
 * and partnerships report on HMRC's self-employment pages. Limited companies
 * and LLPs, and organisations with no business type, do not see the report.
 * @param {string | null | undefined} businessType
 * @returns {boolean}
 */
export const hasSelfEmploymentSummary = (
  businessType: string | null | undefined,
): boolean => usesSelfAssessment(businessType);
