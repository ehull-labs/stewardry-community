import { SelfEmploymentSummary } from './SelfEmploymentSummaryService';
import {
  SelfEmploymentSummaryBoxDto,
  UncategorisedAccountTotalDto,
} from './dtos/SelfEmploymentSummaryResponse.dto';
import { AccountingBasis } from '@/common/types/AccountingBasis';

/** The figures the report and the period summary API both respond with. */
export interface SelfEmploymentSummaryFiguresResponse {
  fromDate: string;
  toDate: string;
  basis: AccountingBasis;
  currencyCode: string;
  turnover: number;
  boxes: SelfEmploymentSummaryBoxDto[];
  uncategorised: UncategorisedAccountTotalDto[];
}

/**
 * A summary's figures as both endpoints respond with them: every box less
 * its per-account breakdown, and the uncategorised accounts.
 * @param {SelfEmploymentSummary} summary
 * @returns {SelfEmploymentSummaryFiguresResponse}
 */
export const summaryFiguresResponse = (
  summary: SelfEmploymentSummary,
): SelfEmploymentSummaryFiguresResponse => ({
  fromDate: summary.fromDate,
  toDate: summary.toDate,
  basis: summary.basis,
  currencyCode: summary.currencyCode,
  turnover: summary.turnover,
  boxes: summary.boxes.map(
    ({
      key,
      kind,
      amount,
      allowable,
      disallowable,
      accountIds,
      drillDown,
    }) => ({
      key,
      kind,
      amount,
      allowable,
      disallowable,
      accountIds,
      drillDown,
    }),
  ),
  uncategorised: summary.uncategorised,
});
