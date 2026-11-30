import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';
import { ToNumber } from '@/common/decorators/Validators';
import { parseBoolean } from '@/utils/parse-boolean';
import { MILEAGE_VEHICLE_TYPES, MileageVehicleType } from './MileageAllowance';

export class MileageQuoteQueryDto {
  @IsDateString()
  @IsNotEmpty()
  @ApiProperty({
    description: 'The date of the journey; decides which tax year it counts in',
    example: '2026-11-17',
  })
  paymentDate: string;

  @IsString()
  @IsIn([...MILEAGE_VEHICLE_TYPES])
  @ApiProperty({
    description: 'The vehicle used',
    enum: MILEAGE_VEHICLE_TYPES,
    example: 'car_van',
  })
  vehicleType: MileageVehicleType;

  @ToNumber()
  @IsNumber()
  @IsPositive()
  @ApiProperty({ description: 'Business miles travelled', example: 120 })
  miles: number;

  @ToNumber()
  @IsInt()
  @IsOptional()
  @ApiProperty({
    description:
      'When editing a claim, its expense id, so its own miles are not counted as already claimed',
    required: false,
  })
  expenseId?: number;
}

export class CreateMileageExpenseDto extends MileageQuoteQueryDto {
  @ToNumber()
  @IsInt()
  @IsNotEmpty()
  @ApiProperty({
    description: 'The expense account the allowance is posted to (travel)',
    example: 1,
  })
  expenseAccountId: number;

  @ToNumber()
  @IsInt()
  @IsNotEmpty()
  @ApiProperty({
    description:
      'The account the allowance is credited to: capital introduced or drawings for a sole trader, a director loan account for a company',
    example: 1,
  })
  paymentAccountId: number;

  @IsString()
  @MaxLength(1000)
  @IsOptional()
  @ApiProperty({
    description: 'Where the journey went and why',
    required: false,
  })
  description?: string;

  @IsString()
  @MaxLength(255)
  @IsOptional()
  @ApiProperty({ description: 'A reference for the journey', required: false })
  referenceNo?: string;

  @ToNumber()
  @IsInt()
  @IsOptional()
  @ApiProperty({ required: false })
  branchId?: number;

  @ToNumber()
  @IsInt()
  @IsOptional()
  @ApiProperty({ required: false })
  projectId?: number;

  @IsBoolean()
  @Transform(({ value }) => parseBoolean(value, false))
  @IsOptional()
  @ApiProperty({
    description: 'Whether to publish the expense straight away',
    required: false,
  })
  publish?: boolean;
}

export class EditMileageExpenseDto extends CreateMileageExpenseDto {}

export class MileageAllowanceBandResponseDto {
  @ApiProperty({ example: 100 })
  miles: number;

  @ApiProperty({ example: 0.45 })
  rate: number;

  @ApiProperty({ example: 45 })
  amount: number;
}

export class MileageQuoteResponseDto {
  @ApiProperty({ example: 'car_van' })
  vehicleType: string;

  @ApiProperty({ example: 120 })
  miles: number;

  @ApiProperty({
    example: 9900,
    description:
      'Miles already claimed for this vehicle type in the same tax year',
  })
  milesAlreadyClaimed: number;

  @ApiProperty({ type: [MileageAllowanceBandResponseDto] })
  bands: MileageAllowanceBandResponseDto[];

  @ApiProperty({ example: 54, description: 'The allowance, in pounds' })
  amount: number;

  @ApiProperty({ example: { start: '2026-04-06', end: '2027-04-05' } })
  taxYear: { start: string; end: string };
}
