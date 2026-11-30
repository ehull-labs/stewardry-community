import { ApiProperty } from '@nestjs/swagger';
import { AccountingBasis } from '@/common/types/AccountingBasis';
import {
  SelfEmploymentLayout,
  SHORT_LAYOUT_BOX_KEYS,
  SHORT_LAYOUT_TURNOVER_THRESHOLD,
  ShortLayoutBox,
  TAX_CATEGORY_BOXES,
  TaxCategory,
} from '@/modules/SelfAssessment/TaxCategories';

export class SelfEmploymentSummaryBoxDto {
  @ApiProperty({
    description:
      'The SA103F box: a tax category key. Use of home reports in the premises costs box.',
    enum: TAX_CATEGORY_BOXES,
    enumName: 'SelfEmploymentSummaryBox',
  })
  key: TaxCategory;

  @ApiProperty({ enum: ['income', 'expense'] })
  kind: 'income' | 'expense';

  @ApiProperty({
    description:
      'Net of credit notes and refunds, and may be negative. Net of VAT for ' +
      'a VAT-registered business, including VAT otherwise.',
    example: 1250.5,
  })
  amount: number;

  @ApiProperty({
    description:
      "The allowable part of the amount: each account's amount times its " +
      'business use percentage, rounded down to the penny; nothing from a ' +
      'disallowable account.',
    example: 1000.35,
  })
  allowable: number;

  @ApiProperty({
    description:
      'The disallowable part of the amount: the rest, so allowable and ' +
      'disallowable always add up to the amount.',
    example: 250.15,
  })
  disallowable: number;

  @ApiProperty({
    description: 'The accounts with postings in this box',
    type: [Number],
  })
  accountIds: number[];

  @ApiProperty({
    description:
      "Whether the General Ledger filtered to accountIds, the summary's period and its basis totals the same as the box: false when the box has no postings, or one of its accounts has a sub-account with postings summed in another box (the General Ledger lists sub-accounts too). Link to it only when true.",
    example: true,
  })
  drillDown: boolean;
}

export class UncategorisedAccountTotalDto {
  @ApiProperty()
  accountId: number;

  @ApiProperty()
  name: string;

  @ApiProperty()
  code: string;

  @ApiProperty({ example: 'expense' })
  accountType: string;

  @ApiProperty({ enum: ['income', 'expense'] })
  kind: 'income' | 'expense';

  @ApiProperty({
    description:
      'Left out of every box total; 0 when nothing posted to it in the period',
  })
  amount: number;

  @ApiProperty({
    description:
      "Whether the General Ledger filtered to this account, the summary's period and its basis totals the same as the amount: false when nothing posted to it, or a sub-account of it has postings. Link to it only when true.",
    example: true,
  })
  drillDown: boolean;
}

export class SelfEmploymentSummaryShortBoxDto {
  @ApiProperty({
    description: 'The SA103S box',
    enum: SHORT_LAYOUT_BOX_KEYS,
    enumName: 'SelfEmploymentSummaryShortBox',
  })
  key: ShortLayoutBox;

  @ApiProperty({ enum: ['income', 'expense'] })
  kind: 'income' | 'expense';

  @ApiProperty({
    description: 'The SA103F boxes summed into this box, by key',
    enum: TAX_CATEGORY_BOXES,
    isArray: true,
  })
  boxes: TaxCategory[];
}

export class SelfEmploymentSummaryResponseDto {
  @ApiProperty({ example: '2026-04-06' })
  fromDate: string;

  @ApiProperty({ example: '2027-04-05' })
  toDate: string;

  @ApiProperty({ enum: AccountingBasis })
  basis: AccountingBasis;

  @ApiProperty({ description: 'Base currency of the figures', example: 'GBP' })
  currencyCode: string;

  @ApiProperty({ description: "The turnover box's amount" })
  turnover: number;

  @ApiProperty({
    description: "Every SA103F box, in HMRC's order",
    type: [SelfEmploymentSummaryBoxDto],
  })
  boxes: SelfEmploymentSummaryBoxDto[];

  @ApiProperty({
    description:
      'Every income and expense account with no tax category, whether or not anything posted to it in the period',
    type: [UncategorisedAccountTotalDto],
  })
  uncategorised: UncategorisedAccountTotalDto[];

  @ApiProperty({
    description: `The layout to open on: short (SA103S) when turnover for the tax year the period is in, from its 6 April to its 5 April or today if earlier, is under £${SHORT_LAYOUT_TURNOVER_THRESHOLD.toLocaleString('en-GB')}, full (SA103F) otherwise`,
    enum: ['short', 'full'],
    enumName: 'SelfEmploymentLayout',
  })
  suggestedLayout: SelfEmploymentLayout;

  @ApiProperty({
    description:
      "The short layout's boxes in HMRC's order, each the sum of the full boxes it names",
    type: [SelfEmploymentSummaryShortBoxDto],
  })
  shortLayout: SelfEmploymentSummaryShortBoxDto[];
}
