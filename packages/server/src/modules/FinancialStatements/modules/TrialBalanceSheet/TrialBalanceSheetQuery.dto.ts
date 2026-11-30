import { NumberFormatQueryDto } from '@/modules/BankingTransactions/dtos/NumberFormatQuery.dto';
import { FinancialSheetBranchesQueryDto } from '../../dtos/FinancialSheetBranchesQuery.dto';
import { INumberFormatQuery } from '../../types/Report.types';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsOptional,
  ValidateNested,
  IsIn,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { parseBoolean } from '@/utils/parse-boolean';
import { ApiProperty } from '@nestjs/swagger';

export class TrialBalanceSheetQueryDto extends FinancialSheetBranchesQueryDto {
  @ApiProperty({
    description: 'Start date for the trial balance sheet',
    required: false,
    type: Date,
  })
  @IsDateString()
  @IsOptional()
  fromDate: Date;

  @ApiProperty({
    description: 'End date for the trial balance sheet',
    required: false,
    type: Date,
  })
  @IsDateString()
  @IsOptional()
  toDate: Date;

  @ValidateNested()
  @Type(() => NumberFormatQueryDto)
  @IsOptional()
  numberFormat: INumberFormatQuery;

  @ApiProperty({
    description:
      "Accounting basis: accrual counts income and costs when invoiced or billed, cash when the money moves. Defaults to the organisation's basis.",
    required: false,
    enum: ['cash', 'accrual'],
  })
  @IsIn(['cash', 'accrual'])
  @IsOptional()
  basis?: 'cash' | 'accrual';

  @ApiProperty({
    description: 'Filter out zero balance accounts',
    required: false,
    type: Boolean,
    default: false,
  })
  @IsBoolean()
  @Transform(({ value }) => parseBoolean(value, false))
  @IsOptional()
  noneZero: boolean;

  @ApiProperty({
    description: 'Filter out accounts with no transactions',
    required: false,
    type: Boolean,
    default: false,
  })
  @IsBoolean()
  @Transform(({ value }) => parseBoolean(value, false))
  @IsOptional()
  noneTransactions: boolean;

  @ApiProperty({
    description: 'Show only active accounts',
    required: false,
    type: Boolean,
    default: false,
  })
  @IsBoolean()
  @Transform(({ value }) => parseBoolean(value, false))
  @IsOptional()
  onlyActive: boolean;

  @ApiProperty({
    description: 'Filter by specific account IDs',
    required: false,
    type: [Number],
  })
  @IsArray()
  @IsOptional()
  accountIds: number[];
}
