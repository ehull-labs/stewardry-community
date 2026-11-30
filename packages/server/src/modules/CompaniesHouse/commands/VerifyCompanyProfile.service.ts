import {
  BadGatewayException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { events } from '@/common/events/events';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { OrganizationCompanyProfile } from '@/modules/System/models/OrganizationCompanyProfileModel';
import {
  CompaniesHouseAuthError,
  CompaniesHouseClient,
  CompaniesHouseError,
  CompaniesHouseRateLimitError,
  CompanyNotFoundError,
  CompanyProfile,
} from '../CompaniesHouseClient';
import { ICompanyProfileChangedEventPayload } from '../CompanyProfile.types';

/**
 * Looks a company up in the register and stores what came back.
 *
 * The register is asked only when someone asks us to ask it. Nothing here
 * runs on a schedule: the stored row carries `fetchedAt`, so a consumer can
 * decide for itself whether the answer is old enough to be worth refreshing,
 * and we spend no rate limit guessing on its behalf.
 *
 * Overrides survive a re-verification. Someone who corrected a value did so
 * knowingly, and silently discarding that because the register was asked
 * again would be the wrong way round: the newer fact is not automatically
 * the truer one.
 */
@Injectable()
export class VerifyCompanyProfileService {
  constructor(
    private readonly tenancyContext: TenancyContext,
    private readonly configService: ConfigService,
    @Inject(OrganizationCompanyProfile.name)
    private readonly profileModel: typeof OrganizationCompanyProfile,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Builds a register client, or explains why it cannot.
   */
  private client(): CompaniesHouseClient {
    const apiKey = this.configService.get<string>('companiesHouse.apiKey');

    if (!apiKey) {
      // Said plainly rather than as a 500: without a key this feature is
      // switched off, not broken, and the caller can fall back to typing.
      throw new BadRequestException(
        'Companies House lookup is not configured on this server. ' +
          'Set COMPANIES_HOUSE_API_KEY to enable it.',
      );
    }
    const baseUrl = this.configService.get<string>('companiesHouse.baseUrl');

    return new CompaniesHouseClient({ apiKey, baseUrl });
  }

  /**
   * Asks the register, and turns its failure into an answer.
   *
   * Without this the client's errors reach Nest as bare `Error`s, which have
   * no status attached, so the default handler discards a message that said
   * exactly what was wrong and returns "Internal server error". Someone who
   * mistyped a company number was told the server was broken.
   *
   * The status chosen says whose problem it is. A number with no record is
   * the caller's to fix and is the only one of these that is a 4xx about
   * their input; a refused key or an exhausted rate limit is ours, and
   * dressing either up as a bad request would send them looking in the wrong
   * place.
   *
   * @param {string} companyNumber - An already normalised company number.
   * @returns {Promise<CompanyProfile>} The register's profile.
   */
  private async fetch(companyNumber: string): Promise<CompanyProfile> {
    try {
      return await this.client().getCompanyProfile(companyNumber);
    } catch (error) {
      if (error instanceof CompanyNotFoundError) {
        throw new NotFoundException(
          `No company found on the Companies House register with number ` +
            `${companyNumber}. Check the number and try again.`,
        );
      }
      if (error instanceof CompaniesHouseRateLimitError) {
        // Passed through rather than flattened, so the interface can say
        // "shortly" instead of "something went wrong".
        throw new HttpException(
          'Companies House is temporarily rate limiting lookups. Try again ' +
            'in a few minutes.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      if (error instanceof CompaniesHouseAuthError) {
        // Our credential, not theirs. Deliberately vague to the caller and
        // precise in the log, because the fix is on this side.
        throw new ServiceUnavailableException(
          "The Companies House lookup is unavailable. The server's register " +
            'credentials were rejected.',
        );
      }
      if (error instanceof CompaniesHouseError) {
        throw new BadGatewayException(
          'The Companies House register could not be reached. Try again ' +
            'shortly.',
        );
      }
      throw error;
    }
  }

  /**
   * Fetches a company from the register and saves it against this
   * organisation, keeping any overrides already recorded.
   * @param {string} companyNumber
   */
  public async execute(companyNumber: string) {
    const tenant = await this.tenancyContext.getTenant();
    const normalised = normaliseCompanyNumber(companyNumber);

    const profile = await this.fetch(normalised);
    const existing = await this.profileModel
      .query()
      .findOne({ tenantId: tenant.id });

    const row = {
      tenantId: tenant.id,
      ...toColumns(profile),
      source: 'companies_house',
      fetchedAt: new Date(),
      rawProfile: profile as unknown as Record<string, any>,
      // Deliberately carried forward, not reset.
      overrides: existing?.overrides ?? null,
    };
    if (existing) {
      await this.profileModel.query().patchAndFetchById(existing.id, row);
    } else {
      await this.profileModel.query().insert(row);
    }
    // Triggers `onCompanyProfileChanged`.
    await this.eventEmitter.emitAsync(events.companyProfile.changed, {
      tenantId: tenant.id,
      organizationId: tenant.organizationId,
      source: 'register',
    } as ICompanyProfileChangedEventPayload);

    return this.profileModel.query().findOne({ tenantId: tenant.id });
  }
}

/**
 * Companies House numbers are eight characters, upper case, and people paste
 * them with spaces. Normalising here means a lookup succeeds for input that
 * is right in substance and untidy in form.
 */
export const normaliseCompanyNumber = (value: string): string => {
  const cleaned = (value ?? '').replace(/\s+/g, '').toUpperCase();

  if (!cleaned) {
    throw new BadRequestException('A company number is required.');
  }
  // Short all-numeric numbers are conventionally written without their
  // leading zeros; the register wants them padded back to eight.
  return /^\d+$/.test(cleaned) ? cleaned.padStart(8, '0') : cleaned;
};

/** Flattens the register's profile onto our columns. */
const toColumns = (profile: CompanyProfile) => ({
  companyNumber: profile.companyNumber,
  companyName: profile.companyName ?? null,
  companyStatus: profile.status ?? null,
  companyType: profile.companyType ?? null,
  incorporationDate: profile.dateOfCreation ?? null,
  registeredOffice: profile.registeredOffice ?? null,
  sicCodes: profile.sicCodes ?? [],
  accountingReferenceDay: profile.accounts.accountingReferenceDate?.day ?? null,
  accountingReferenceMonth:
    profile.accounts.accountingReferenceDate?.month ?? null,
  lastAccountsMadeUpTo: profile.accounts.lastAccountsMadeUpTo ?? null,
  lastAccountsType: profile.accounts.lastAccountsType,
  nextAccountsPeriodStart: profile.accounts.nextPeriodStart ?? null,
  nextAccountsPeriodEnd: profile.accounts.nextPeriodEnd ?? null,
  nextAccountsDue: profile.accounts.nextDue ?? null,
});
