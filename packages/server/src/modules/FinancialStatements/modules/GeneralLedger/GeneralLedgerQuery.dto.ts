import { NumberFormatQueryDto } from '@/modules/BankingTransactions/dtos/NumberFormatQuery.dto';
import { FinancialSheetBranchesQueryDto } from '../../dtos/FinancialSheetBranchesQuery.dto';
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

export class GeneralLedgerQueryDto extends FinancialSheetBranchesQueryDto {
  @ApiProperty({
    description: 'Start date for the general ledger report',
    example: '2024-01-01',
    required: false,
    type: String,
  })
  @IsDateString()
  @IsOptional()
  fromDate: Date | string;

  @ApiProperty({
    description: 'End date for the general ledger report',
    example: '2024-12-31',
    required: false,
    type: String,
  })
  @IsDateString()
  @IsOptional()
  toDate: Date | string;

  @ApiProperty({
    description:
      "Accounting basis: accrual counts income and costs when invoiced or billed, cash when the money moves. Defaults to the organisation's basis.",
    required: false,
    enum: ['cash', 'accrual'],
  })
  @IsIn(['cash', 'accrual'])
  @IsOptional()
  basis: 'cash' | 'accrual';

  @ValidateNested()
  @Type(() => NumberFormatQueryDto)
  numberFormat: NumberFormatQueryDto;

  @ApiProperty({
    description: 'Whether to exclude transactions from the report',
    example: false,
    required: false,
    default: false,
  })
  @Transform(({ value }) => parseBoolean(value, false))
  @IsBoolean()
  @IsOptional()
  noneTransactions: boolean;

  @ApiProperty({
    description: 'Array of account IDs to filter the report',
    example: [1, 2, 3],
    required: false,
    type: [Number],
  })
  // query strings deliver ids as strings; the report matches them against numeric account ids
  @Type(() => Number)
  @IsArray()
  @IsOptional()
  accountsIds: number[];
}
