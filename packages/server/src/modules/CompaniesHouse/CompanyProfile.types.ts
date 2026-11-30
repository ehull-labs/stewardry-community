/**
 * The shape Stewardry hands to anything asking about a company.
 *
 * It is deliberately not the register's own shape. A consumer wants the
 * answer and wants to know how far to trust it, so every response carries
 * both: the values, and where each came from.
 */

/** Where a value came from. */
export type CompanyFactSource =
  /** Looked up in the Companies House register. */
  | 'companies_house'
  /** Typed by a person, over a verified value or in place of one. */
  | 'user';

export interface CompanyProfileProvenance {
  /** How the record as a whole was last established. */
  source: CompanyFactSource;
  /** When the register was last actually asked. Null if it never was. */
  fetchedAt: string | null;
  /** Fields a person has typed over, so a consumer can tell them apart. */
  overriddenFields: string[];
}

export interface CompanyProfileResponse {
  /** Verified values with any overrides applied: what to actually use. */
  effective: Record<string, any>;
  /** What the register said, before anyone edited it. */
  verified: Record<string, any>;
  provenance: CompanyProfileProvenance;
}

/** Payload of `events.companyProfile.changed`. */
export interface ICompanyProfileChangedEventPayload {
  tenantId: number;
  organizationId: string;
  /**
   * What changed: `register` when the Companies House record was fetched
   * again, `organization` when the organisation's own details were edited.
   */
  source: 'register' | 'organization';
}
