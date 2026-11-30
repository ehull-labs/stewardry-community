import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { IsOptional, ToNumber } from '@/common/decorators/Validators';
import { DiscountType } from '@/common/types/Discount';
import { RecurringInvoiceAction } from '../models/RecurringInvoiceProfile';

const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** One line of the saved invoice, copied exactly into every invoice made. */
export class RecurringInvoiceLineDto {
  @IsOptional()
  @IsInt()
  @ApiProperty({ required: false, example: 1 })
  index?: number;

  @ToNumber()
  @IsInt()
  @IsNotEmpty()
  @ApiProperty({ example: 1 })
  itemId: number;

  @IsOptional()
  @IsString()
  @ApiProperty({ required: false, example: 'Monthly bookkeeping' })
  description?: string;

  @ToNumber()
  @IsNumber()
  @ApiProperty({ example: 1 })
  quantity: number;

  @ToNumber()
  @IsNumber()
  @ApiProperty({ example: 250 })
  rate: number;

  @IsOptional()
  @ToNumber()
  @IsNumber()
  @ApiProperty({ required: false, example: 0 })
  discount?: number;

  @IsOptional()
  @IsEnum(DiscountType)
  @ApiProperty({ required: false, enum: DiscountType })
  discountType?: DiscountType;

  @IsOptional()
  @ToNumber()
  @IsInt()
  @ApiProperty({ required: false, example: 1 })
  taxRateId?: number;

  @IsOptional()
  @ToNumber()
  @IsInt()
  @ApiProperty({ required: false })
  warehouseId?: number;

  @IsOptional()
  @ToNumber()
  @IsInt()
  @ApiProperty({ required: false })
  projectId?: number;
}

export class RecurringInvoiceProfileDto {
  @ToNumber()
  @IsInt()
  @IsNotEmpty()
  @ApiProperty({ description: 'Customer ID', example: 1 })
  customerId: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecurringInvoiceLineDto)
  @ArrayMinSize(1)
  @ApiProperty({ type: [RecurringInvoiceLineDto], minItems: 1 })
  entries: RecurringInvoiceLineDto[];

  @IsOptional()
  @ToNumber()
  @IsInt()
  @ApiProperty({ required: false })
  branchId?: number;

  @IsOptional()
  @ToNumber()
  @IsInt()
  @ApiProperty({ required: false })
  warehouseId?: number;

  @IsOptional()
  @ToNumber()
  @IsInt()
  @ApiProperty({ required: false })
  projectId?: number;

  @IsOptional()
  @ToNumber()
  @IsInt()
  @ApiProperty({ required: false })
  pdfTemplateId?: number;

  @IsOptional()
  @IsString()
  @ApiProperty({ required: false })
  referenceNo?: string;

  @IsOptional()
  @IsString()
  @ApiProperty({ required: false })
  invoiceMessage?: string;

  @IsOptional()
  @IsString()
  @ApiProperty({ required: false })
  termsConditions?: string;

  @IsOptional()
  @IsBoolean()
  @ApiProperty({ required: false, default: false })
  isInclusiveTax?: boolean;

  @IsOptional()
  @ToNumber()
  @IsNumber()
  @ApiProperty({ required: false })
  discount?: number;

  @IsOptional()
  @IsEnum(DiscountType)
  @ApiProperty({ required: false, enum: DiscountType })
  discountType?: DiscountType;

  @IsOptional()
  @ToNumber()
  @IsNumber()
  @ApiProperty({ required: false })
  adjustment?: number;

  @IsOptional()
  @IsEnum(RecurringInvoiceAction)
  @ApiProperty({
    description: 'What each occurrence does with the invoice it makes.',
    enum: RecurringInvoiceAction,
    default: RecurringInvoiceAction.Draft,
    required: false,
  })
  action?: RecurringInvoiceAction;

  @IsOptional()
  @ToNumber()
  @IsInt()
  @Min(0)
  @Max(365)
  @ApiProperty({
    description: 'Days after the invoice date it falls due; 0 is on receipt.',
    required: false,
    default: 0,
  })
  dueDays?: number;

  @IsIn(['week', 'month', 'year'])
  @ApiProperty({ enum: ['week', 'month', 'year'], example: 'month' })
  unit: 'week' | 'month' | 'year';

  @IsOptional()
  @ToNumber()
  @IsInt()
  @Min(1)
  @Max(99)
  @ApiProperty({
    description: 'Every how many units: 3 months is quarterly.',
    required: false,
    default: 1,
  })
  interval?: number;

  @Matches(CALENDAR_DATE, { message: 'startDate must be YYYY-MM-DD' })
  @ApiProperty({ example: '2026-12-01' })
  startDate: string;

  @IsOptional()
  @Matches(CALENDAR_DATE, { message: 'endDate must be YYYY-MM-DD' })
  @ApiProperty({ required: false, nullable: true, example: '2027-11-30' })
  endDate?: string | null;

  @IsOptional()
  @ToNumber()
  @IsInt()
  @Min(1)
  @ApiProperty({
    description: 'Stop after making this many invoices.',
    required: false,
    nullable: true,
  })
  invoicesLimit?: number | null;
}
