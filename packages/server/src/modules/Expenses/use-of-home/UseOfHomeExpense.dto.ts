import { ApiProperty, PickType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ToNumber } from '@/common/decorators/Validators';
import { parseBoolean } from '@/utils/parse-boolean';

const CLAIM_MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/** The most hours a month has: 31 days of 24 hours. */
export const USE_OF_HOME_MAXIMUM_HOURS = 744;

export class UseOfHomeQuoteQueryDto {
  @IsString()
  @Matches(CLAIM_MONTH_PATTERN, { message: 'month must be written YYYY-MM' })
  @ApiProperty({
    description: 'The calendar month claimed for, YYYY-MM',
    example: '2026-11',
  })
  month: string;

  @ToNumber()
  @IsInt()
  @Min(0)
  @Max(USE_OF_HOME_MAXIMUM_HOURS)
  @ApiProperty({
    description:
      'The hours worked at home that month, at most 744; fewer than 25 gives no claim',
    example: 60,
    minimum: 0,
    maximum: USE_OF_HOME_MAXIMUM_HOURS,
  })
  hours: number;

  @ToNumber()
  @IsInt()
  @IsOptional()
  @ApiProperty({
    description:
      'When editing a claim, its expense id, so it is not counted as the claim already made for the month',
    required: false,
  })
  expenseId?: number;
}

export class CreateUseOfHomeExpenseDto extends PickType(
  UseOfHomeQuoteQueryDto,
  ['month', 'hours'] as const,
) {
  @ToNumber()
  @IsInt()
  @IsNotEmpty()
  @ApiProperty({
    description:
      'The account the claim is credited to: capital introduced or drawings for a sole trader',
    example: 1,
  })
  paymentAccountId: number;

  @IsString()
  @MaxLength(1000)
  @IsOptional()
  @ApiProperty({ required: false })
  description?: string;

  @IsString()
  @MaxLength(255)
  @IsOptional()
  @ApiProperty({ required: false })
  referenceNo?: string;

  @ToNumber()
  @IsInt()
  @IsOptional()
  @ApiProperty({ required: false })
  branchId?: number;

  @IsBoolean()
  @Transform(({ value }) => parseBoolean(value, false))
  @IsOptional()
  @ApiProperty({
    description: 'Whether to publish the expense straight away',
    required: false,
  })
  publish?: boolean;
}

export class EditUseOfHomeExpenseDto extends CreateUseOfHomeExpenseDto {}

export class UseOfHomeQuoteResponseDto {
  @ApiProperty({ example: '2026-11' })
  month: string;

  @ApiProperty({ example: 60 })
  hours: number;

  @ApiProperty({
    example: true,
    description: 'Whether the hours give a claim (25 or more)',
  })
  eligible: boolean;

  @ApiProperty({ example: 18, description: 'The flat amount, in pounds' })
  amount: number;

  @ApiProperty({
    example: 25,
    description: 'The fewest hours that give a claim',
  })
  minimumHours: number;

  @ApiProperty({
    example: null,
    nullable: true,
    description: 'The expense id of the claim already made for this month',
  })
  existingClaimId: number | null;
}
