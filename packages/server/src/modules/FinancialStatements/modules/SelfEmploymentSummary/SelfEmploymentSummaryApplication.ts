import { Injectable } from '@nestjs/common';
import { SHORT_LAYOUT_BOXES } from '@/modules/SelfAssessment/TaxCategories';
import { SelfEmploymentSummaryService } from './SelfEmploymentSummaryService';
import { summaryFiguresResponse } from './SelfEmploymentSummaryFigures';
import { SelfEmploymentSummaryQueryDto } from './dtos/SelfEmploymentSummaryQuery.dto';
import { SelfEmploymentSummaryResponseDto } from './dtos/SelfEmploymentSummaryResponse.dto';

@Injectable()
export class SelfEmploymentSummaryApplication {
  constructor(private readonly summaryService: SelfEmploymentSummaryService) {}

  /**
   * The self-employment summary report: box totals with their accounts,
   * turnover, the uncategorised accounts, the suggested layout and the short
   * layout's boxes.
   * @param {SelfEmploymentSummaryQueryDto} query
   * @returns {Promise<SelfEmploymentSummaryResponseDto>}
   */
  public async report(
    query: SelfEmploymentSummaryQueryDto,
  ): Promise<SelfEmploymentSummaryResponseDto> {
    const summary = await this.summaryService.summary(query);

    return {
      ...summaryFiguresResponse(summary),
      suggestedLayout: summary.suggestedLayout,
      shortLayout: SHORT_LAYOUT_BOXES.map(({ key, kind, boxes }) => ({
        key,
        kind,
        boxes: [...boxes],
      })),
    };
  }
}
