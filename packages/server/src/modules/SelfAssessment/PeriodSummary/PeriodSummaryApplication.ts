import { Injectable } from '@nestjs/common';
import { SelfEmploymentSummaryService } from '@/modules/FinancialStatements/modules/SelfEmploymentSummary/SelfEmploymentSummaryService';
import { SelfEmploymentSummaryQueryDto } from '@/modules/FinancialStatements/modules/SelfEmploymentSummary/dtos/SelfEmploymentSummaryQuery.dto';
import { summaryFiguresResponse } from '@/modules/FinancialStatements/modules/SelfEmploymentSummary/SelfEmploymentSummaryFigures';
import { digitalRecords } from './DigitalRecords';
import { PeriodSummaryResponseDto } from './dtos/PeriodSummaryResponse.dto';

@Injectable()
export class PeriodSummaryApplication {
  constructor(private readonly summaryService: SelfEmploymentSummaryService) {}

  /**
   * The self-employment summary for a period within one tax year, with the
   * number of source transactions behind it and the hash of their records
   * and the accounts they went to.
   * @param {SelfEmploymentSummaryQueryDto} query
   * @returns {Promise<PeriodSummaryResponseDto>}
   */
  public async periodSummary(
    query: SelfEmploymentSummaryQueryDto,
  ): Promise<PeriodSummaryResponseDto> {
    const summary = await this.summaryService.summary(query);

    return {
      ...summaryFiguresResponse(summary),
      ...digitalRecords(summary.postings, summary.accounts),
    };
  }
}
