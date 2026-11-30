import { CompanyProfile } from './CompaniesHouseClient';
import { suggestedAccountingPeriod, suggestedFacts } from './CompanyFacts';

const profile = (
  overrides: Partial<CompanyProfile['accounts']>,
): CompanyProfile => ({
  companyNumber: '13766118',
  companyName: 'BUDD AND TODD LTD',
  status: 'active',
  companyType: 'ltd',
  dateOfCreation: '2021-11-25',
  sicCodes: ['62012'],
  registeredOffice: '1 Example Street, Hull, HU1 1AA',
  accounts: {
    accountingReferenceDate: { day: 30, month: 11 },
    lastAccountsMadeUpTo: null,
    lastAccountsType: 'none',
    nextPeriodStart: null,
    nextPeriodEnd: null,
    nextDue: null,
    ...overrides,
  },
});

describe('suggestedAccountingPeriod', () => {
  it('uses the period the register states for the next accounts', () => {
    const period = suggestedAccountingPeriod(
      profile({
        nextPeriodStart: '2024-12-01',
        nextPeriodEnd: '2025-11-30',
        lastAccountsMadeUpTo: '2024-11-30',
      }),
    );
    expect(period).toEqual({ start: '2024-12-01', end: '2025-11-30' });
  });

  it('starts the day after the last accounts where no next period is stated', () => {
    const period = suggestedAccountingPeriod(
      profile({ lastAccountsMadeUpTo: '2024-11-30' }),
    );
    expect(period.start).toBe('2024-12-01');
  });

  it('starts at incorporation for a company that has never filed', () => {
    const period = suggestedAccountingPeriod(profile({}));
    expect(period.start).toBe('2021-11-25');
  });
});

describe('suggestedFacts', () => {
  it('offers the registered facts, and SIC codes rather than invented prose', () => {
    const facts = suggestedFacts(
      profile({ nextPeriodStart: '2024-12-01', nextPeriodEnd: '2025-11-30' }),
    );
    expect(facts).toEqual({
      companyName: 'BUDD AND TODD LTD',
      registrationNumber: '13766118',
      periodStart: '2024-12-01',
      periodEnd: '2025-11-30',
      sicCodes: ['62012'],
      registeredOffice: '1 Example Street, Hull, HU1 1AA',
      status: 'active',
    });
  });
});
