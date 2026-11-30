import { ApiProperty } from '@nestjs/swagger';
import {
  IsDateString,
  IsOptional,
  ValidateNested,
  IsIn,
} from 'class-validator';
import { Type } from 'class-transformer';
import { NumberFormatQueryDto } from '@/modules/BankingTransactions/dtos/NumberFormatQuery.dto';

export class SalesTaxLiabilitySummaryQueryDto {
  @ApiProperty({
    description: 'Start date for the sales tax liability summary',
    example: '2024-01-01',
    required: false,
  })
  @IsDateString()
  @IsOptional()
  fromDate: Date;

  @ApiProperty({
    description: 'End date for the sales tax liability summary',
    example: '2024-01-31',
    required: false,
  })
  @IsDateString()
  @IsOptional()
  toDate: Date;

  @ApiProperty({
    description:
      "Accounting basis: accrual counts income and costs when invoiced or billed, cash when the money moves. Defaults to the organisation's basis.",
    required: false,
    enum: ['cash', 'accrual'],
  })
  @IsIn(['cash', 'accrual'])
  @IsOptional()
  basis?: 'cash' | 'accrual';

  @ValidateNested()
  @Type(() => NumberFormatQueryDto)
  @IsOptional()
  numberFormat: NumberFormatQueryDto;
}
