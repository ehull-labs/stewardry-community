import { IsArray, IsOptional } from 'class-validator';
import { TransactionsByContactQueryDto } from '../TransactionsByContact/TransactionsByContactQuery.dto';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class TransactionsByCustomerQueryDto extends TransactionsByContactQueryDto {
  @IsArray()
  @IsOptional()
  @ApiPropertyOptional({
    description: 'Array of customer IDs to include',
    example: [1, 2, 3],
    type: [Number],
  })
  customersIds: number[];
}
