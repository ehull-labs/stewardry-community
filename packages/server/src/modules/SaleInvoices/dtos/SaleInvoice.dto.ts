import { IsOptional, ToNumber } from '@/common/decorators/Validators';
import { SaleItemEntryDto } from '@/modules/TransactionItemEntry/dto/SaleItemEntry.dto';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { MAX_PAYMENT_TERMS_DAYS } from '../PaymentTerms';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

enum DiscountType {
  Percentage = 'percentage',
  Amount = 'amount',
}

export class PaymentMethodDto {
  @ApiProperty({
    description: 'The ID of the payment integration',
    example: 1,
  })
  @IsInt()
  paymentIntegrationId: number;

  @ApiProperty({
    description: 'Whether the payment method is enabled',
    example: true,
  })
  @IsBoolean()
  enable: boolean;
}

class AttachmentDto {
  @IsString()
  key: string;
}

class CommandSaleInvoiceDto {
  @ToNumber()
  @IsInt()
  @IsNotEmpty()
  @ApiProperty({ description: 'Customer ID', example: 1 })
  customerId: number;

  @IsDateString()
  @IsNotEmpty()
  @ApiProperty({ description: 'Invoice date', example: '2023-01-01T00:00:00Z' })
  invoiceDate: Date;

  @IsOptional()
  @IsDateString()
  @ApiProperty({
    description:
      'Due date. Optional when the invoice has payment terms, which then set it; a due date the terms would not give makes them Custom.',
    required: false,
    example: '2023-01-15T00:00:00Z',
  })
  dueDate?: Date;

  @IsOptional()
  @ToNumber()
  @IsInt()
  @Min(0)
  @Max(MAX_PAYMENT_TERMS_DAYS)
  @ApiProperty({
    description:
      "Payment terms in days after the invoice date; 0 is on receipt and null is Custom. Left out, a new invoice takes the customer's terms, then the organisation's.",
    required: false,
    nullable: true,
    minimum: 0,
    maximum: MAX_PAYMENT_TERMS_DAYS,
    example: 14,
  })
  paymentTermsDays?: number | null;

  @IsOptional()
  @IsString()
  @ApiProperty({
    description: 'Invoice number',
    required: false,
    example: 'INV-001',
  })
  invoiceNo?: string;

  @IsOptional()
  @IsString()
  @ApiProperty({
    description: 'Reference number',
    required: false,
    example: 'REF-001',
  })
  referenceNo?: string;

  @IsOptional()
  @IsBoolean()
  @ApiProperty({
    description: 'Whether the invoice is delivered',
    default: false,
    required: false,
  })
  delivered: boolean = false;

  @IsOptional()
  @IsString()
  @ApiProperty({
    description: 'Invoice message',
    required: false,
    example: 'Thank you for your business',
  })
  invoiceMessage?: string;

  @IsOptional()
  @IsString()
  @ApiProperty({
    description: 'Terms and conditions',
    required: false,
    example: 'Payment due within 14 days',
  })
  termsConditions?: string;

  @IsOptional()
  @ToNumber()
  @IsNumber()
  @Min(0)
  @ApiProperty({
    description: 'Exchange rate',
    required: false,
    minimum: 0,
    example: 1.0,
  })
  exchangeRate?: number;

  @IsOptional()
  @ToNumber()
  @IsInt()
  @ApiProperty({ description: 'Warehouse ID', required: false, example: 1 })
  warehouseId?: number;

  @IsOptional()
  @ToNumber()
  @IsInt()
  @ApiProperty({ description: 'Branch ID', required: false, example: 1 })
  branchId?: number;

  @IsOptional()
  @ToNumber()
  @IsInt()
  @ApiProperty({ description: 'Project ID', required: false, example: 1 })
  projectId?: number;

  @IsOptional()
  @IsBoolean()
  @ApiProperty({
    description: 'Whether tax is inclusive',
    required: false,
    example: false,
  })
  isInclusiveTax?: boolean;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SaleItemEntryDto)
  @ArrayMinSize(1)
  @ApiProperty({
    description: 'Invoice line items',
    type: [SaleItemEntryDto],
    minItems: 1,
  })
  entries: SaleItemEntryDto[];

  @IsOptional()
  @ToNumber()
  @IsInt()
  @ApiProperty({ description: 'PDF template ID', required: false, example: 1 })
  pdfTemplateId?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PaymentMethodDto)
  @ApiProperty({
    description: 'Payment methods',
    type: [PaymentMethodDto],
    required: false,
  })
  paymentMethods?: PaymentMethodDto[];

  @IsOptional()
  @ToNumber()
  @IsNumber()
  @ApiProperty({ description: 'Discount value', required: false, example: 10 })
  discount?: number;

  @IsOptional()
  @IsEnum(DiscountType)
  @ApiProperty({
    description: 'Discount type',
    enum: DiscountType,
    required: false,
    example: DiscountType.Percentage,
  })
  discountType?: DiscountType;

  @IsOptional()
  @ToNumber()
  @IsNumber()
  @ApiProperty({
    description: 'Adjustment amount',
    required: false,
    example: 5,
  })
  adjustment?: number;

  @IsOptional()
  @ToNumber()
  @IsInt()
  @ApiProperty({
    description: 'ID of the estimate this invoice is created from',
    required: false,
    example: 1,
  })
  fromEstimateId?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AttachmentDto)
  @ApiProperty({
    description: 'The attachments of the sale receipt',
    example: [{ key: '123456' }],
  })
  attachments?: AttachmentDto[];
}

export class CreateSaleInvoiceDto extends CommandSaleInvoiceDto {}
export class EditSaleInvoiceDto extends CommandSaleInvoiceDto {}
