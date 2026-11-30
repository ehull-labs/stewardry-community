import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsNotEmpty, IsOptional } from 'class-validator';

export class VatReturnQueryDto {
  @ApiProperty({
    description: 'First day of the VAT period',
    example: '2026-01-01',
  })
  @IsDateString()
  @IsNotEmpty()
  fromDate: string;

  @ApiProperty({
    description: 'Last day of the VAT period',
    example: '2026-03-31',
  })
  @IsDateString()
  @IsNotEmpty()
  toDate: string;

  @ApiProperty({
    description:
      'Invoice (accrual) or cash basis. Defaults to cash when the ' +
      "organisation's VAT scheme is cash accounting, otherwise accrual.",
    enum: ['accrual', 'cash'],
    required: false,
  })
  @IsEnum(['accrual', 'cash'])
  @IsOptional()
  basis?: 'accrual' | 'cash';
}
