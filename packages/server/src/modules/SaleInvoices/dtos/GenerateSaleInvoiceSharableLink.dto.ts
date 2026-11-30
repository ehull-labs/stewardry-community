import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional } from 'class-validator';

export class GenerateSaleInvoiceSharableLinkDto {
  @IsOptional()
  @IsIn(['public', 'private'])
  @ApiPropertyOptional({
    description: 'Determines whether the link is accessible by anyone.',
    enum: ['public', 'private'],
    default: 'public',
  })
  publicity?: string;

  @IsOptional()
  @IsDateString()
  @ApiPropertyOptional({
    description:
      'The date the shared link expires at the end of the day. Without one, the link stays payable until the invoice is paid or voided.',
    example: '2026-11-07',
  })
  expiryTime?: string;
}
