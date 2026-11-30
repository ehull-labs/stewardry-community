import { Controller, Get, Param } from '@nestjs/common';
import { WarehousesApplication } from './WarehousesApplication.service';
import {
  ApiExtraModels,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { ApiCommonHeaders } from '@/common/decorators/ApiCommonHeaders';
import { ItemWarehousesResponseDto } from './Items/dtos/ItemWarehousesResponse.dto';
import { ScopeResource } from '@/modules/Auth/scopes/ScopeResource.decorator';
import { ApiScope } from '@/common/types/Scopes';
import { WithoutRolePermission } from '@/modules/Roles/WithoutRolePermission.decorator';

@Controller('items')
@ScopeResource({
  read: ApiScope.WarehousesRead,
  write: ApiScope.WarehousesWrite,
})
@ApiTags('Warehouses')
@ApiCommonHeaders()
@ApiExtraModels(ItemWarehousesResponseDto)
export class WarehouseItemsController {
  constructor(private warehousesApplication: WarehousesApplication) {}

  @Get(':id/warehouses')
  @WithoutRolePermission('stock per warehouse, shown on item pickers in forms')
  @ApiOperation({
    summary: 'Retrieves the item associated warehouses.',
  })
  @ApiResponse({
    status: 200,
    description:
      'The item associated warehouses have been successfully retrieved.',
    schema: {
      type: 'array',
      items: { $ref: getSchemaPath(ItemWarehousesResponseDto) },
    },
  })
  @ApiResponse({ status: 404, description: 'The item not found.' })
  @ApiParam({
    name: 'id',
    required: true,
    type: Number,
    description: 'The item id',
  })
  getItemWarehouses(@Param('id') itemId: string) {
    return this.warehousesApplication.getItemWarehouses(Number(itemId));
  }
}
