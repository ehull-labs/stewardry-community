import axios from 'axios';
import { CompaniesHouseClient } from './CompaniesHouseClient';

jest.mock('axios', () => {
  const create = jest.fn();
  return { __esModule: true, default: { create }, create };
});

const SEARCH_RESPONSE = {
  items: [
    {
      title: 'BUDD AND TODD LTD',
      company_number: '13766118',
      company_status: 'active',
      company_type: 'ltd',
      date_of_creation: '2021-11-25',
      address_snippet: '1 Example Street, Hull, HU1 1AA',
    },
    {
      // No company number: nothing to identify it by, so dropped.
      title: 'GHOST ENTRY',
      company_number: '',
    },
  ],
};

const PROFILE_RESPONSE = {
  company_name: 'BUDD AND TODD LTD',
  company_number: '13766118',
  company_status: 'active',
  type: 'ltd',
  date_of_creation: '2021-11-25',
  sic_codes: ['62012', '62020'],
  registered_office_address: {
    address_line_1: '1 Example Street',
    locality: 'Hull',
    postal_code: 'HU1 1AA',
  },
  accounts: {
    accounting_reference_date: { day: '30', month: '11' },
    last_accounts: { made_up_to: '2024-11-30', type: 'micro-entity' },
    next_accounts: {
      period_start_on: '2024-12-01',
      period_end_on: '2025-11-30',
      due_on: '2026-08-31',
    },
  },
};

describe('CompaniesHouseClient', () => {
  const get = jest.fn();

  beforeEach(() => {
    get.mockReset();
    // Clear the call history too, not only the return value. Without this
    // every assertion about how the client was constructed can be satisfied
    // by some earlier test's call, which is how the blank-base-URL case first
    // passed against the very behaviour it was written to catch.
    (axios.create as jest.Mock).mockClear();
    (axios.create as jest.Mock).mockReturnValue({ get });
  });

  const client = () => new CompaniesHouseClient({ apiKey: 'test-key' });

  it('authenticates with the key as a basic username, as the register expects', () => {
    client();
    expect(axios.create).toHaveBeenCalledWith(
      expect.objectContaining({
        auth: { username: 'test-key', password: '' },
        baseURL: 'https://api.company-information.service.gov.uk',
      }),
    );
  });

  it('reaches the live register when the base URL is blank, not localhost', () => {
    // Compose passes an unset host variable through as an empty string, so
    // this is what production actually handed the client. Nullish coalescing
    // treated it as a deliberate override; axios then resolved the relative
    // path against no base at all and asked localhost, and Verify failed with
    // ECONNREFUSED 127.0.0.1:80 instead of saying anything useful.
    new CompaniesHouseClient({ apiKey: 'test-key', baseUrl: '' });

    expect(axios.create).toHaveBeenCalledWith(
      expect.objectContaining({
        baseURL: 'https://api.company-information.service.gov.uk',
      }),
    );
  });

  it('still honours a real base URL, which is what tests point at', () => {
    new CompaniesHouseClient({
      apiKey: 'test-key',
      baseUrl: 'http://127.0.0.1:9999/register/',
    });

    expect(axios.create).toHaveBeenCalledWith(
      expect.objectContaining({ baseURL: 'http://127.0.0.1:9999/register' }),
    );
  });

  it('maps search results and drops entries without a company number', async () => {
    get.mockResolvedValue({ data: SEARCH_RESPONSE });

    const results = await client().searchCompanies('budd and todd');

    expect(get).toHaveBeenCalledWith('/search/companies', {
      params: { q: 'budd and todd', items_per_page: 10 },
    });
    expect(results).toEqual([
      {
        companyNumber: '13766118',
        title: 'BUDD AND TODD LTD',
        status: 'active',
        companyType: 'ltd',
        dateOfCreation: '2021-11-25',
        addressSnippet: '1 Example Street, Hull, HU1 1AA',
      },
    ]);
  });

  it('maps a profile, including the next accounting period', async () => {
    get.mockResolvedValue({ data: PROFILE_RESPONSE });

    const profile = await client().getCompanyProfile('13766118');

    expect(profile.companyName).toBe('BUDD AND TODD LTD');
    expect(profile.sicCodes).toEqual(['62012', '62020']);
    expect(profile.registeredOffice).toBe('1 Example Street, Hull, HU1 1AA');
    expect(profile.accounts).toEqual({
      accountingReferenceDate: { day: 30, month: 11 },
      lastAccountsMadeUpTo: '2024-11-30',
      lastAccountsType: 'micro-entity',
      nextPeriodStart: '2024-12-01',
      nextPeriodEnd: '2025-11-30',
      nextDue: '2026-08-31',
    });
  });

  it('says what a 401 means rather than reporting a failed request', async () => {
    get.mockRejectedValue({ response: { status: 401 } });

    await expect(client().searchCompanies('anything')).rejects.toThrow(
      /rejected the API key/,
    );
  });

  it('reports an unknown company as unknown, not as an error', async () => {
    get.mockRejectedValue({ response: { status: 404 } });

    await expect(client().getCompanyProfile('99999999')).rejects.toThrow(
      /no record of company 99999999/,
    );
  });

  it('names the rate limit when the register applies it', async () => {
    get.mockRejectedValue({ response: { status: 429 } });

    await expect(client().searchCompanies('anything')).rejects.toThrow(
      /rate limiting/,
    );
  });
});
