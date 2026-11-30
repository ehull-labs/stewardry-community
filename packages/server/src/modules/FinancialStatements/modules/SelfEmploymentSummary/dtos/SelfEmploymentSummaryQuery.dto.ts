import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsOptional } from 'class-validator';
import { AccountingBasis } from '@/common/types/AccountingBasis';

export class SelfEmploymentSummaryQueryDto {
  @ApiProperty({
    description:
      'First day of the period. Defaults to the start of the tax year the ' +
      'period ends in, or of the current tax year.',
    example: '2026-04-06',
    required: false,
  })
  @IsDateString()
  @IsOptional()
  fromDate?: string;

  @ApiProperty({
    description:
      'Last day of the period, in the same tax year as the first. Defaults ' +
      "to today, or the end of the first day's tax year if that is earlier.",
    example: '2027-04-05',
    required: false,
  })
  @IsDateString()
  @IsOptional()
  toDate?: string;

  @ApiProperty({
    description:
      "Accrual or cash basis. Defaults to the organisation's accounting basis.",
    enum: AccountingBasis,
    required: false,
  })
  @IsEnum(AccountingBasis)
  @IsOptional()
  basis?: AccountingBasis;
}
