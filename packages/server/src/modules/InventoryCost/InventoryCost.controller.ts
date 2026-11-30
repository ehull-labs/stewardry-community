import { Controller, Get, Query } from '@nestjs/common';
import { GetItemsInventoryValuationListService } from './queries/GetItemsInventoryValuationList.service';
import { GetInventoyItemsCostQueryDto } from './dtos/GetInventoryItemsCostQuery.dto';
import { GetInventoryItemsCostResponseDto } from './dtos/GetInventoryItemsCostResponse.dto';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiCommonHeaders } from '@/common/decorators/ApiCommonHeaders';
import { ScopeResource } from '@/modules/Auth/scopes/ScopeResource.decorator';
import { ApiScope } from '@/common/types/Scopes';
import { RequireRolePermission } from '@/modules/Roles/RequirePermission.decorator';
import { AbilitySubject } from '@/modules/Roles/Roles.types';

@Controller('inventory-cost')
@ScopeResource({ read: ApiScope.InventoryRead, write: ApiScope.InventoryWrite })
@ApiTags('Inventory Cost')
@ApiCommonHeaders()
export class InventoryCostController {
  constructor(
    private readonly inventoryItemCost: GetItemsInventoryValuationListService,
  ) {}

  @Get('items')
  @RequireRolePermission('View', AbilitySubject.Item)
  @ApiOperation({ summary: 'Get items inventory valuation list' })
  @ApiResponse({
    status: 200,
    description: 'Items inventory cost list',
    type: GetInventoryItemsCostResponseDto,
  })
  async getItemsCost(
    @Query() itemsCostsQueryDto: GetInventoyItemsCostQueryDto,
  ): Promise<GetInventoryItemsCostResponseDto> {
    const costs = await this.inventoryItemCost.getItemsInventoryValuationList(
      itemsCostsQueryDto.itemsIds,
      itemsCostsQueryDto.date,
    );
    return { costs };
  }
}
