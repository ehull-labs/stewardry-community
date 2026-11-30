import { UNITED_KINGDOM } from '@/components/Organization/businessType';

interface OrganisationDetails {
  location?: string | null;
  businessType?: string | null;
}

/**
 * Whether the dashboard asks for the business type. Only an existing GB
 * organisation can be without one (new ones choose it at setup), and only
 * someone who may change the organisation details can answer. Answering sets
 * the business type and nothing else (ADR 0005).
 * @param {OrganisationDetails} metadata - The current organisation's metadata.
 * @param {boolean} canChangeDetails - May mutate Preferences.
 * @returns {boolean}
 */
export const asksForBusinessType = (
  metadata: OrganisationDetails | null | undefined,
  canChangeDetails: boolean,
): boolean =>
  !!metadata &&
  canChangeDetails &&
  metadata.location === UNITED_KINGDOM &&
  !metadata.businessType;
