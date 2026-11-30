import { createServer, Server } from 'node:http';
import { CompaniesHouseClient } from './CompaniesHouseClient';
import { OrganizationCompanyProfile } from '@/modules/System/models/OrganizationCompanyProfileModel';

/**
 * The path from register to stored record, end to end.
 *
 * A stand-in register rather than a mocked client: the mapping at the HTTP
 * boundary is exactly the part worth testing, and a mock of our own client
 * would assert our assumptions back at us. The stand-in speaks the register's
 * real payload shape, snake_case and nesting included.
 */
const REGISTER_PAYLOAD = {
  company_number: '13766118',
  company_name: 'BUDD AND TODD LTD',
  company_status: 'active',
  type: 'ltd',
  date_of_creation: '2021-11-24',
  sic_codes: ['62012', '62020'],
  registered_office_address: {
    address_line_1: '1 High Street',
    locality: 'Hull',
    region: 'East Yorkshire',
    postal_code: 'HU1 1AA',
  },
  accounts: {
    accounting_reference_date: { day: 30, month: 11 },
    last_accounts: { made_up_to: '2024-11-30' },
    next_accounts: {
      period_start_on: '2024-12-01',
      period_end_on: '2025-11-30',
      due_on: '2026-08-31',
    },
  },
};

describe('register to stored company record', () => {
  let server: Server;
  let baseUrl: string;
  let sawAuthHeader: string | undefined;

  beforeAll(async () => {
    server = createServer((req, res) => {
      sawAuthHeader = req.headers.authorization;
      if (req.url?.startsWith('/company/13766118')) {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify(REGISTER_PAYLOAD));
        return;
      }
      res.writeHead(404).end('{}');
    });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const address = server.address();
    baseUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('authenticates the way the register expects, not with a bearer token', async () => {
    await new CompaniesHouseClient({ apiKey: 'k', baseUrl }).getCompanyProfile(
      '13766118',
    );
    // HTTP basic, key as username, empty password — however key-shaped it is.
    expect(sawAuthHeader).toBe(`Basic ${Buffer.from('k:').toString('base64')}`);
  });

  it('carries every field the record stores, through to effective values', async () => {
    const profile = await new CompaniesHouseClient({
      apiKey: 'k',
      baseUrl,
    }).getCompanyProfile('13766118');

    // Store it the way the service does.
    const record = Object.assign(new OrganizationCompanyProfile(), {
      companyNumber: profile.companyNumber,
      companyName: profile.companyName,
      companyStatus: profile.status,
      companyType: profile.companyType,
      incorporationDate: profile.dateOfCreation,
      registeredOffice: profile.registeredOffice,
      sicCodes: profile.sicCodes,
      accountingReferenceDay: profile.accounts.accountingReferenceDate?.day,
      accountingReferenceMonth: profile.accounts.accountingReferenceDate?.month,
      lastAccountsMadeUpTo: profile.accounts.lastAccountsMadeUpTo,
      nextAccountsPeriodStart: profile.accounts.nextPeriodStart,
      nextAccountsPeriodEnd: profile.accounts.nextPeriodEnd,
      nextAccountsDue: profile.accounts.nextDue,
      source: 'companies_house',
    }) as OrganizationCompanyProfile;

    expect(record.effective).toMatchObject({
      companyNumber: '13766118',
      companyName: 'BUDD AND TODD LTD',
      companyStatus: 'active',
      companyType: 'ltd',
      incorporationDate: '2021-11-24',
      // Assembled from five separate register fields into one line.
      registeredOffice: '1 High Street, Hull, East Yorkshire, HU1 1AA',
      sicCodes: ['62012', '62020'],
      accountingReferenceDay: 30,
      accountingReferenceMonth: 11,
      lastAccountsMadeUpTo: '2024-11-30',
      nextAccountsPeriodStart: '2024-12-01',
      nextAccountsPeriodEnd: '2025-11-30',
      nextAccountsDue: '2026-08-31',
    });
  });

  it('never carries a tax reference, because the register has none', async () => {
    const profile = await new CompaniesHouseClient({
      apiKey: 'k',
      baseUrl,
    }).getCompanyProfile('13766118');

    expect(JSON.stringify(profile)).not.toMatch(/utr/i);
  });

  it('says plainly when the register has no such company', async () => {
    await expect(
      new CompaniesHouseClient({ apiKey: 'k', baseUrl }).getCompanyProfile(
        '00000000',
      ),
    ).rejects.toThrow(/no record of/i);
  });
});
