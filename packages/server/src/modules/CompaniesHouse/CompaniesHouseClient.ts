import axios, { AxiosInstance } from 'axios';

/**
 * Reads the Companies House public register.
 *
 * This exists so a company's details are looked up rather than typed: find
 * the company, and the public facts — name, number, what it does, when its
 * accounts run to — arrive confirmed and labelled with where they came from.
 * Everything here is public data; the API key identifies this service to
 * Companies House and grants nothing a visit to the register would not.
 *
 * The key is held by the service and never reaches a browser, which is why
 * the interface reaches Companies House through this service rather than
 * directly — that, and the register does not answer cross-origin calls.
 *
 * Responses are mapped explicitly at this boundary, on the same reasoning as
 * the Stewardry client: an explicit mapping fails loudly when a field is
 * renamed, and a generic one quietly produces undefined.
 */

export interface CompaniesHouseClientOptions {
  /** A Companies House API key, from developer.company-information.service.gov.uk */
  apiKey: string;
  /** Overridable for tests. Defaults to the live register. */
  baseUrl?: string;
  /** Per-request timeout in milliseconds. Defaults to 10s. */
  timeout?: number;
}

/** One company in a search result list. */
export interface CompanySearchHit {
  companyNumber: string;
  title: string;
  status: string | null;
  companyType: string | null;
  dateOfCreation: string | null;
  /** Registered office, in one line, as the register summarises it. */
  addressSnippet: string | null;
}

/** The register's profile of one company, as much of it as we keep. */
export interface CompanyProfile {
  companyNumber: string;
  companyName: string;
  status: string | null;
  companyType: string | null;
  dateOfCreation: string | null;
  sicCodes: string[];
  registeredOffice: string | null;
  accounts: {
    /** The day and month the accounting year ends on, e.g. 31 March. */
    accountingReferenceDate: { day: number; month: number } | null;
    lastAccountsMadeUpTo: string | null;
    /** The type of the last accounts filed, or `none` if there aren't any. */
    lastAccountsType: string;
    /** The period the next accounts must cover, where the register states it. */
    nextPeriodStart: string | null;
    nextPeriodEnd: string | null;
    nextDue: string | null;
  };
}

const LIVE_REGISTER = 'https://api.company-information.service.gov.uk';

/**
 * What went wrong at the register, in a form the caller can act on.
 *
 * The messages here were always specific; the type was not, so everything
 * arrived as a bare `Error` and a caller had two options — match on the
 * message text, or treat a mistyped company number the same as the register
 * being down. Both are wrong, and the second is what actually happened: a
 * number that does not exist surfaced as "Internal server error".
 *
 * The distinction that matters is whose problem it is. A number with no
 * record is the person's to correct; a rejected key or a rate limit is ours,
 * and telling them to check their typing would be a lie.
 */
export class CompaniesHouseError extends Error {
  constructor(
    message: string,
    /** The register's status code, where it gave one. */
    readonly status?: number,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** The register has no such company. The number is wrong. */
export class CompanyNotFoundError extends CompaniesHouseError {}

/** Our API key was refused. Nothing the person asking can do about it. */
export class CompaniesHouseAuthError extends CompaniesHouseError {}

/** We are asking too often. Worth trying again shortly. */
export class CompaniesHouseRateLimitError extends CompaniesHouseError {}

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value.trim() : null;

const joinAddress = (address: unknown): string | null => {
  if (typeof address !== 'object' || address === null) return null;
  const parts = [
    'address_line_1',
    'address_line_2',
    'locality',
    'region',
    'postal_code',
  ]
    .map((key) => text((address as Record<string, unknown>)[key]))
    .filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : null;
};

export class CompaniesHouseClient {
  private readonly http: AxiosInstance;

  constructor(options: CompaniesHouseClientOptions) {
    this.http = axios.create({
      // `||`, not `??`: an empty base URL is an absent one, not an override
      // to honour. Nullish coalescing let a blank through, and axios resolves
      // a relative path against no base by asking localhost, so the register
      // lookup failed with ECONNREFUSED 127.0.0.1:80 rather than saying it
      // was misconfigured.
      baseURL: (options.baseUrl || LIVE_REGISTER).replace(/\/+$/, ''),
      timeout: options.timeout ?? 10_000,
      // The register authenticates with HTTP basic: the key is the username
      // and the password is empty. Not a bearer token, however key-shaped.
      auth: { username: options.apiKey, password: '' },
      headers: { Accept: 'application/json' },
    });
  }

  private async get<T>(
    path: string,
    params: Record<string, unknown>,
    subject: string,
  ): Promise<T> {
    try {
      const response = await this.http.get<T>(path, { params });
      return response.data;
    } catch (error) {
      const status = (error as { response?: { status?: number } }).response
        ?.status;
      if (status === 401) {
        throw new CompaniesHouseAuthError(
          'Companies House rejected the API key (401). Check ' +
            'COMPANIES_HOUSE_API_KEY against the developer hub.',
          status,
        );
      }
      if (status === 404) {
        throw new CompanyNotFoundError(
          `Companies House has no record of ${subject}.`,
          status,
        );
      }
      if (status === 429) {
        throw new CompaniesHouseRateLimitError(
          'Companies House is rate limiting this service (429). Wait a few ' +
            'minutes and try again.',
          status,
        );
      }
      throw new CompaniesHouseError(
        `The Companies House request for ${subject} failed` +
          (status ? ` with status ${status}` : '') +
          `: ${(error as Error).message}`,
        status,
      );
    }
  }

  /**
   * Companies matching a name or number, as the register ranks them.
   * @param {string} query - A company name or number.
   * @returns {Promise<CompanySearchHit[]>} Matching companies, best first.
   */
  public async searchCompanies(query: string): Promise<CompanySearchHit[]> {
    const data = await this.get<Record<string, any>>(
      '/search/companies',
      { q: query, items_per_page: 10 },
      `companies matching "${query}"`,
    );
    const items: any[] = Array.isArray(data?.items) ? data.items : [];
    return items
      .filter((item) => text(item?.company_number))
      .map((item) => ({
        companyNumber: item.company_number,
        title: text(item.title) ?? item.company_number,
        status: text(item.company_status),
        companyType: text(item.company_type),
        dateOfCreation: text(item.date_of_creation),
        addressSnippet: text(item.address_snippet),
      }));
  }

  /**
   * The register's profile of one company.
   * @param {string} companyNumber - The Companies House number.
   * @returns {Promise<CompanyProfile>} The profile.
   */
  public async getCompanyProfile(
    companyNumber: string,
  ): Promise<CompanyProfile> {
    const data = await this.get<Record<string, any>>(
      `/company/${encodeURIComponent(companyNumber)}`,
      {},
      `company ${companyNumber}`,
    );
    const accounts = data?.accounts ?? {};
    const reference = accounts?.accounting_reference_date;
    const day = Number(reference?.day);
    const month = Number(reference?.month);
    return {
      companyNumber: text(data?.company_number) ?? companyNumber,
      companyName: text(data?.company_name) ?? companyNumber,
      status: text(data?.company_status),
      companyType: text(data?.type),
      dateOfCreation: text(data?.date_of_creation),
      sicCodes: Array.isArray(data?.sic_codes)
        ? data.sic_codes.filter(
            (code: unknown): code is string => typeof code === 'string',
          )
        : [],
      registeredOffice: joinAddress(data?.registered_office_address),
      accounts: {
        accountingReferenceDate:
          Number.isInteger(day) && Number.isInteger(month) && day > 0
            ? { day, month }
            : null,
        lastAccountsMadeUpTo: text(accounts?.last_accounts?.made_up_to),
        lastAccountsType: text(accounts?.last_accounts?.type) ?? 'none',
        nextPeriodStart: text(accounts?.next_accounts?.period_start_on),
        nextPeriodEnd: text(accounts?.next_accounts?.period_end_on),
        nextDue: text(accounts?.next_accounts?.due_on ?? accounts?.next_due),
      },
    };
  }
}
