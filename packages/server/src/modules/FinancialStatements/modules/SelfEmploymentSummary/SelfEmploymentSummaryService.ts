import { HttpStatus, Injectable } from '@nestjs/common';
import { ServiceError } from '@/modules/Items/ServiceError';
import {
  SelfEmploymentLayout,
  suggestedLayout,
} from '@/modules/SelfAssessment/TaxCategories';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { AccountingBasis } from '@/common/types/AccountingBasis';
import { AccountingBasisService } from '../../common/AccountingBasisService';
import { ReportPeriodService } from '../../common/ReportPeriodService';
import {
  layoutTurnoverPeriod,
  selfEmploymentSummaryPeriod,
} from './SelfEmploymentSummaryPeriod';
import { ERRORS } from './constants';
import { SelfEmploymentSummaryRepository } from './SelfEmploymentSummaryRepository';
import {
  SelfEmploymentAccount,
  SelfEmploymentFigures,
  summariseSelfEmployment,
} from './SelfEmploymentSummary';
import { usesSelfAssessment } from '@/modules/Organization/BusinessType';

export interface SelfEmploymentSummaryQuery {
  /** `YYYY-MM-DD`; defaults with `toDate` to this tax year so far. */
  fromDate?: string;
  /** `YYYY-MM-DD`, in the same tax year as `fromDate`. */
  toDate?: string;
  /** Defaults to the organisation's accounting basis. */
  basis?: AccountingBasis;
}

export interface SelfEmploymentSummary extends SelfEmploymentFigures {
  /** The income and expense accounts the figures were summed over. */
  accounts: SelfEmploymentAccount[];
  fromDate: string;
  toDate: string;
  basis: AccountingBasis;
  currencyCode: string;
  /**
   * Short when turnover for the tax year the period is in, from its start to
   * its end or today if earlier, is under the threshold; else full.
   */
  suggestedLayout: SelfEmploymentLayout;
}

/**
 * The self-employment summary for a period within one tax year, on an
 * accounting basis, from the books. The report endpoint and the period
 * summary API both read it here.
 */
@Injectable()
export class SelfEmploymentSummaryService {
  constructor(
    private readonly repository: SelfEmploymentSummaryRepository,
    private readonly accountingBasis: AccountingBasisService,
    private readonly reportPeriod: ReportPeriodService,
    private readonly tenancyContext: TenancyContext,
  ) {}

  /**
   * Only sole traders and partnerships have one: limited companies and LLPs
   * are refused.
   * @param {SelfEmploymentSummaryQuery} query
   * @returns {Promise<SelfEmploymentSummary>}
   */
  public async summary(
    query: SelfEmploymentSummaryQuery,
  ): Promise<SelfEmploymentSummary> {
    const metadata = await this.tenancyContext.getTenantMetadata();
    if (!usesSelfAssessment(metadata?.businessType)) {
      throw new ServiceError(
        ERRORS.NOT_FOR_BUSINESS_TYPE,
        'The self-employment summary is for sole traders and partnerships only.',
        null,
        HttpStatus.FORBIDDEN,
      );
    }
    const today = this.reportPeriod.today(metadata?.timezone);
    const { fromDate, toDate } = selfEmploymentSummaryPeriod(query, today);
    const basis = await this.accountingBasis.resolve(query.basis);

    const accounts = await this.repository.incomeAndExpenseAccounts();
    const figuresFor = async (from: string, to: string) =>
      summariseSelfEmployment(
        accounts,
        await this.repository.ledgerRows(
          accounts.map((account) => account.id),
          from,
          to,
          basis,
        ),
      );
    const figures = await figuresFor(fromDate, toDate);

    // The layout follows the turnover of the whole tax year so far, not of
    // the period, so each quarter of a £120,000 year is full.
    const year = layoutTurnoverPeriod(fromDate, today);
    const yearTurnover =
      year === null
        ? 0
        : year.fromDate === fromDate && year.toDate === toDate
          ? figures.turnover
          : (await figuresFor(year.fromDate, year.toDate)).turnover;

    return {
      fromDate,
      toDate,
      basis,
      currencyCode: metadata?.baseCurrency,
      ...figures,
      accounts,
      suggestedLayout: suggestedLayout(yearTurnover),
    };
  }
}
