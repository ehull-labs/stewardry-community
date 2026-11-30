import { Controller, Get, Param } from '@nestjs/common';
import { ResourceService } from './ResourceService';
import {
  ApiExtraModels,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { ResourceMetaResponseDto } from './dtos/ResourceMetaResponse.dto';
import { ScopeResource } from '@/modules/Auth/scopes/ScopeResource.decorator';
import { ApiScope } from '@/common/types/Scopes';
import { WithoutRolePermission } from '@/modules/Roles/WithoutRolePermission.decorator';

@Controller('resources')
@ScopeResource({ read: ApiScope.ResourcesRead, write: null })
@ApiTags('resources')
@ApiExtraModels(ResourceMetaResponseDto)
export class ResourceController {
  constructor(private readonly resourcesService: ResourceService) {}

  @Get('/:resourceModel/meta')
  @WithoutRolePermission('column definitions only, no organisation data')
  @ApiOperation({ summary: 'Retrieves the resource meta' })
  @ApiParam({
    name: 'resourceModel',
    description: 'The resource model name (e.g., SaleInvoice, Customer, Item)',
    example: 'SaleInvoice',
    required: true,
  })
  @ApiResponse({
    status: 200,
    description: 'Retrieves the resource meta',
    schema: {
      $ref: getSchemaPath(ResourceMetaResponseDto),
    },
  })
  getResourceMeta(
    @Param('resourceModel') resourceModel: string,
  ): ResourceMetaResponseDto {
    const resourceMeta = this.resourcesService.getResourceMeta(resourceModel);

    return this.resourcesService.localizeResourceMeta(
      resourceMeta,
    ) as ResourceMetaResponseDto;
  }
}
