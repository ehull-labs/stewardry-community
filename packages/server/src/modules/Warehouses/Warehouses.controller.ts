import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { WarehousesApplication } from './WarehousesApplication.service';
import {
  ApiExtraModels,
  ApiOperation,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { CreateWarehouseDto, EditWarehouseDto } from './dtos/Warehouse.dto';
import { WarehouseResponseDto } from './dtos/WarehouseResponse.dto';
import { ApiCommonHeaders } from '@/common/decorators/ApiCommonHeaders';
import { ScopeResource } from '@/modules/Auth/scopes/ScopeResource.decorator';
import { ApiScope } from '@/common/types/Scopes';
import { RequireRolePermission } from '@/modules/Roles/RequirePermission.decorator';
import { AbilitySubject } from '@/modules/Roles/Roles.types';
import { WithoutRolePermission } from '@/modules/Roles/WithoutRolePermission.decorator';

@Controller('warehouses')
@ScopeResource({
  read: ApiScope.WarehousesRead,
  write: ApiScope.WarehousesWrite,
})
@ApiTags('Warehouses')
@ApiExtraModels(WarehouseResponseDto)
@ApiCommonHeaders()
export class WarehousesController {
  constructor(private warehousesApplication: WarehousesApplication) {}

  @Post()
  @RequireRolePermission('Mutate', AbilitySubject.Preferences)
  @ApiOperation({ summary: 'Create a warehouse' })
  createWarehouse(@Body() createWarehouseDTO: CreateWarehouseDto) {
    return this.warehousesApplication.createWarehouse(createWarehouseDTO);
  }

  @Put(':id')
  @RequireRolePermission('Mutate', AbilitySubject.Preferences)
  editWarehouse(
    @Param('id') warehouseId: string,
    @Body() editWarehouseDTO: EditWarehouseDto,
  ) {
    return this.warehousesApplication.editWarehouse(
      Number(warehouseId),
      editWarehouseDTO,
    );
  }

  @Delete(':id')
  @RequireRolePermission('Mutate', AbilitySubject.Preferences)
  @ApiOperation({ summary: 'Delete a warehouse' })
  deleteWarehouse(@Param('id') warehouseId: string) {
    return this.warehousesApplication.deleteWarehouse(Number(warehouseId));
  }

  @Get(':id')
  @WithoutRolePermission('reference data that forms across the app read')
  @ApiOperation({ summary: 'Get a warehouse' })
  @ApiResponse({
    status: 200,
    description: 'The warehouse details have been successfully retrieved.',
    schema: { $ref: getSchemaPath(WarehouseResponseDto) },
  })
  getWarehouse(@Param('id') warehouseId: string) {
    return this.warehousesApplication.getWarehouse(Number(warehouseId));
  }

  @Get()
  @WithoutRolePermission('reference data that forms across the app read')
  @ApiOperation({ summary: 'Get all warehouses' })
  @ApiResponse({
    status: 200,
    description: 'The warehouses have been successfully retrieved.',
    schema: {
      type: 'array',
      items: { $ref: getSchemaPath(WarehouseResponseDto) },
    },
  })
  getWarehouses() {
    return this.warehousesApplication.getWarehouses();
  }

  @Post('activate')
  @RequireRolePermission('Mutate', AbilitySubject.Preferences)
  @ApiOperation({ summary: 'Activate a warehouse' })
  activateWarehouses() {
    return this.warehousesApplication.activateWarehouses();
  }

  @Put(':id/mark-primary')
  @RequireRolePermission('Mutate', AbilitySubject.Preferences)
  @ApiOperation({ summary: 'Mark a warehouse as primary' })
  markWarehousePrimary(@Param('id') warehouseId: string) {
    return this.warehousesApplication.markWarehousePrimary(Number(warehouseId));
  }
}
