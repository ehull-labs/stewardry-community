import type { CompanyProfile } from './CompaniesHouseClient';

/**
 * What the public register can confirm about a company, and what it cannot.
 *
 * Companies House knows a company's name, number, activities and accounting
 * dates, and it is the authority on all of them. It does not know a company's
 * tax reference — that is issued separately and published nowhere — so any
 * such value is something a person told us, and has to be labelled that way
 * rather than sitting indistinguishably beside verified data.
 *
 * Everything derived here is therefore tagged with where it came from. A
 * value that was looked up and a value that was typed are different kinds of
 * fact, and the difference is worth keeping.
 */

/** A pre-filled value and where it came from, so the form can say so. */
export interface SuggestedFacts {
  companyName: string;
  registrationNumber: string;
  /** The accounting period the next accounts are due to cover, where known. */
  periodStart: string | null;
  periodEnd: string | null;
  /**
   * SIC codes as a starting point for the principal activities sentence.
   * Codes rather than prose — the register returns no descriptions, and a
   * wrong description asserted confidently is worse than a code to look up.
   */
  sicCodes: string[];
  registeredOffice: string | null;
  status: string | null;
}

const isoDate = (value: Date): string => value.toISOString().slice(0, 10);

const dayAfter = (iso: string): string | null => {
  const date = new Date(`${iso}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  date.setUTCDate(date.getUTCDate() + 1);
  return isoDate(date);
};

/**
 * The accounting period the company's next accounts are expected to cover.
 *
 * The register states it directly for most companies. Where it does not, the
 * period is derived: it starts the day after the last accounts were made up
 * to — or at incorporation for a first year — and runs to the accounting
 * reference date. A person can and should correct it; corporation tax
 * periods have rules of their own, and a first period longer than twelve
 * months is two accounting periods, which is a conversation for the form
 * rather than a guess
 * to make here.
 *
 * @param {CompanyProfile} profile - The register's profile.
 * @returns {{ start: string | null; end: string | null }} ISO dates, where known.
 */
export const suggestedAccountingPeriod = (
  profile: CompanyProfile,
): { start: string | null; end: string | null } => {
  const { accounts } = profile;
  if (accounts.nextPeriodStart && accounts.nextPeriodEnd) {
    return { start: accounts.nextPeriodStart, end: accounts.nextPeriodEnd };
  }

  const start = accounts.lastAccountsMadeUpTo
    ? dayAfter(accounts.lastAccountsMadeUpTo)
    : profile.dateOfCreation;
  return { start, end: accounts.nextPeriodEnd };
};

/**
 * Everything the register can suggest for the form, in one shape.
 * @param {CompanyProfile} profile - The register's profile.
 * @returns {SuggestedFacts} Suggestions, each traceable to the register.
 */
export const suggestedFacts = (profile: CompanyProfile): SuggestedFacts => {
  const period = suggestedAccountingPeriod(profile);
  return {
    companyName: profile.companyName,
    registrationNumber: profile.companyNumber,
    periodStart: period.start,
    periodEnd: period.end,
    sicCodes: profile.sicCodes,
    registeredOffice: profile.registeredOffice,
    status: profile.status,
  };
};
