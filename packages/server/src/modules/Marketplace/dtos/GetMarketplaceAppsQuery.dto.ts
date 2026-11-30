import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNumber, IsString, Max, MaxLength, Min } from 'class-validator';
import { IsOptional } from '@/common/decorators/Validators';
import {
  MARKETPLACE_APPS_MAX_PAGE_SIZE,
  MARKETPLACE_APPS_PAGE_SIZE,
} from '../constants';

export class GetMarketplaceAppsQueryDto {
  @ApiPropertyOptional({ description: 'Page number', example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({
    description: 'Page size',
    example: MARKETPLACE_APPS_PAGE_SIZE,
    minimum: 1,
    maximum: MARKETPLACE_APPS_MAX_PAGE_SIZE,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(MARKETPLACE_APPS_MAX_PAGE_SIZE)
  pageSize?: number = MARKETPLACE_APPS_PAGE_SIZE;

  @ApiPropertyOptional({
    description: 'Searches in the app name, slug and publisher name',
    example: 'stripe',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  search?: string;
}
