import { UNITED_KINGDOM } from './businessType';

interface VatRegistration {
  location?: string | null;
  vatRegistered?: boolean | null;
}

/**
 * Whether the organisation's forms and dashboard show VAT: the tax rate
 * column, the inclusive or exclusive choice and the dashboard VAT card. A GB
 * business shows them only when it is VAT registered (GLOSSARY.md). An
 * organisation elsewhere has no VAT registered and keeps its tax columns, as
 * does one still loading, so nothing flickers away. Hiding is presentation
 * only: tax already saved on a document stays on it.
 * @param {VatRegistration} organization - The current organisation's metadata.
 * @returns {boolean}
 */
export const showsVat = (
  organization: VatRegistration | null | undefined,
): boolean =>
  !organization ||
  organization.location !== UNITED_KINGDOM ||
  !!organization.vatRegistered;
