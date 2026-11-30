import { ApiProperty } from '@nestjs/swagger';
import { AccountingBasis } from '@/common/types/AccountingBasis';
import {
  SelfEmploymentSummaryBoxDto,
  UncategorisedAccountTotalDto,
} from '@/modules/FinancialStatements/modules/SelfEmploymentSummary/dtos/SelfEmploymentSummaryResponse.dto';

export class PeriodSummaryResponseDto {
  @ApiProperty({ example: '2026-04-06' })
  fromDate: string;

  @ApiProperty({ example: '2026-07-05' })
  toDate: string;

  @ApiProperty({ enum: AccountingBasis })
  basis: AccountingBasis;

  @ApiProperty({ description: 'Base currency of the figures', example: 'GBP' })
  currencyCode: string;

  @ApiProperty({ description: "The turnover box's amount" })
  turnover: number;

  @ApiProperty({
    description:
      "Every SA103F box, in HMRC's order, as the self-employment summary reports it",
    type: [SelfEmploymentSummaryBoxDto],
  })
  boxes: SelfEmploymentSummaryBoxDto[];

  @ApiProperty({
    description:
      'Every income and expense account with no tax category, left out of ' +
      'every box, at 0 when nothing posted to it. Warn before filing when ' +
      'any has an amount.',
    type: [UncategorisedAccountTotalDto],
  })
  uncategorised: UncategorisedAccountTotalDto[];

  @ApiProperty({
    description:
      'The number of source transactions (invoices, bills, expenses, ' +
      'payments, journals and so on) behind the box and uncategorised totals',
    example: 42,
  })
  transactionCount: number;

  @ApiProperty({
    description:
      'Hex SHA-256 over the source transactions behind the totals: one row ' +
      'per transaction, account and date of [reference type, reference ID, ' +
      'date, account ID, amount], sorted, then one row per account posted ' +
      'to of [account ID, tax category, business use percentage, ' +
      'disallowable]. The same books give the same hash; a change to any of ' +
      "those transactions' amount, date or account, or to those accounts' " +
      'tax category, business use or disallowable switch, changes it. ' +
      'Re-saving a transaction or an account unchanged does not.',
    example: 'b5bb9d8014a0f9b1d61e21e796d78dccdf1352f23cd32812f4850b878ae4944c',
  })
  digitalRecordHash: string;
}
