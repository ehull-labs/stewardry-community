import { showsVat } from './vatRegistered';
import { useCurrentOrganizationMetadata } from '@/hooks/query';

/**
 * Whether the current organisation's forms and dashboard show VAT.
 * @returns {boolean}
 */
export function useShowsVat(): boolean {
  return showsVat(useCurrentOrganizationMetadata());
}
