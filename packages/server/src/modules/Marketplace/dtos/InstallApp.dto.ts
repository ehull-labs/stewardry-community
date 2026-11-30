import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsString,
} from 'class-validator';
import { ALL_API_SCOPES } from '@/common/types/Scopes';

export class InstallAppDto {
  @ApiProperty({
    description:
      'The scopes the user consented to. Anything outside the scopes the app declared is rejected.',
    example: ['invoices:read', 'customers:read'],
    enum: ALL_API_SCOPES,
    isArray: true,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(ALL_API_SCOPES.length)
  @ArrayUnique()
  @IsString({ each: true })
  scopes: string[];
}
