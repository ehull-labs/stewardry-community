import { Response } from 'express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { AnyAbility } from '@casl/ability';
import { AcceptType } from '@/constants/accept-type';
import { ExportQuery } from './dtos/ExportQuery.dto';
import { ExportResourceService } from './ExportService';
import { convertAcceptFormatToFormat } from './Export.utils';
import { ScopeResource } from '@/modules/Auth/scopes/ScopeResource.decorator';
import { ApiScope } from '@/common/types/Scopes';
import { AuthorizationGuard } from '@/modules/Roles/Authorization.guard';
import {
  EXPORT_PERMISSION_ACTION,
  getExportPermissionSubject,
} from './ExportPermissions';
import { WithoutRolePermission } from '@/modules/Roles/WithoutRolePermission.decorator';

@Controller('/export')
@ScopeResource({ read: ApiScope.ExportRead, write: null })
@ApiTags('Export')
@UseGuards(AuthorizationGuard)
export class ExportController {
  constructor(private readonly exportResourceApp: ExportResourceService) {}

  @Get()
  @WithoutRolePermission(
    'the handler checks View on the exported resource itself (ExportPermissions)',
  )
  @ApiOperation({ summary: 'Retrieves exported the given resource.' })
  async export(
    @Query() query: ExportQuery,
    @Res({ passthrough: true }) res: Response,
    @Headers('accept') acceptHeader: string,
    @Req() req: Request,
  ) {
    // The resource is chosen per request, so the role check is made here
    // against that resource's own "View" permission.
    const subject = getExportPermissionSubject(query.resource);
    const ability: AnyAbility | undefined = (req as any).ability;

    if (!subject || !ability?.can(EXPORT_PERMISSION_ACTION, subject)) {
      throw new ForbiddenException(
        'You do not have permission to export this resource.',
      );
    }
    const applicationFormat = convertAcceptFormatToFormat(acceptHeader);

    const data = await this.exportResourceApp.export(
      query.resource,
      applicationFormat,
    );
    // Retrieves the csv format.
    if (acceptHeader?.includes(AcceptType.ApplicationCsv)) {
      res.setHeader('Content-Disposition', 'attachment; filename=output.csv');
      res.setHeader('Content-Type', 'text/csv');

      res.send(data);
      // Retrieves the xlsx format.
    } else if (acceptHeader?.includes(AcceptType.ApplicationXlsx)) {
      res.setHeader('Content-Disposition', 'attachment; filename=output.xlsx');
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.send(data);
      // Retrieve the pdf format.
    } else if (acceptHeader?.includes(AcceptType.ApplicationPdf)) {
      res.set({
        'Content-Type': 'application/pdf',
        'Content-Length': data.length,
      });
      res.send(data);
    }
  }
}
