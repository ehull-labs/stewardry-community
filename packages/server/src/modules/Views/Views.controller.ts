import { Controller, Get, Param } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { GetResourceViewsService } from './GetResourceViews.service';
import { ViewResponseDto } from './dtos/ViewResponse.dto';
import { ScopeResource } from '@/modules/Auth/scopes/ScopeResource.decorator';
import { ApiScope } from '@/common/types/Scopes';
import { WithoutRolePermission } from '@/modules/Roles/WithoutRolePermission.decorator';

@Controller('views')
@ScopeResource({ read: ApiScope.ViewsRead, write: ApiScope.ViewsWrite })
@ApiTags('Views')
@ApiExtraModels(ViewResponseDto)
export class ViewsController {
  constructor(
    private readonly getResourceViewsService: GetResourceViewsService,
  ) {}

  @Get('/resource/:resourceModel')
  @WithoutRolePermission(
    'saved list views; each list checks its own permission',
  )
  @ApiParam({
    name: 'resourceModel',
    description: 'The resource model to get views for',
    type: String,
  })
  @ApiResponse({
    status: 200,
    description: 'Specific resource views',
    schema: { $ref: getSchemaPath(ViewResponseDto) },
  })
  @ApiOperation({ summary: 'Get the given resource views' })
  async getResourceViews(@Param('resourceModel') resourceModel: string) {
    const views =
      await this.getResourceViewsService.getResourceViews(resourceModel);
    return views;
  }
}
