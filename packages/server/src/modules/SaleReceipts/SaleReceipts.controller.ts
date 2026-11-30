import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { SaleReceiptApplication } from './SaleReceiptApplication.service';
import {
  ApiExtraModels,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import {
  CreateSaleReceiptDto,
  EditSaleReceiptDto,
} from './dtos/SaleReceipt.dto';
import { GetSaleReceiptsQueryDto } from './dtos/GetSaleReceiptsQuery.dto';
import { SaleReceiptMailOptsDTO } from './types/SaleReceipts.types';
import { AcceptType } from '@/constants/accept-type';
import { Response } from 'express';
import { SaleReceiptResponseDto } from './dtos/SaleReceiptResponse.dto';
import { PaginatedResponseDto } from '@/common/dtos/PaginatedResults.dto';
import { SaleReceiptStateResponseDto } from './dtos/SaleReceiptState.dto';
import { ApiCommonHeaders } from '@/common/decorators/ApiCommonHeaders';
import {
  BulkDeleteDto,
  ValidateBulkDeleteResponseDto,
} from '@/common/dtos/BulkDelete.dto';
import { SaleReceiptHtmlContentResponseDto } from './dtos/SaleReceiptHtmlResponse.dto';
import { ScopeResource } from '@/modules/Auth/scopes/ScopeResource.decorator';
import { ApiScope } from '@/common/types/Scopes';
import { RequireRolePermission } from '@/modules/Roles/RequirePermission.decorator';
import { AbilitySubject } from '@/modules/Roles/Roles.types';

@Controller('sale-receipts')
@ScopeResource({ read: ApiScope.ReceiptsRead, write: ApiScope.ReceiptsWrite })
@ApiTags('Sale Receipts')
@ApiExtraModels(SaleReceiptResponseDto)
@ApiExtraModels(PaginatedResponseDto)
@ApiExtraModels(SaleReceiptStateResponseDto)
@ApiCommonHeaders()
@ApiExtraModels(ValidateBulkDeleteResponseDto)
@ApiExtraModels(SaleReceiptHtmlContentResponseDto)
export class SaleReceiptsController {
  constructor(private saleReceiptApplication: SaleReceiptApplication) {}

  @Post('validate-bulk-delete')
  @RequireRolePermission('Delete', AbilitySubject.SaleReceipt)
  @ApiOperation({
    summary:
      'Validates which sale receipts can be deleted and returns the results.',
  })
  @ApiResponse({
    status: 200,
    description:
      'Validation completed with counts and IDs of deletable and non-deletable sale receipts.',
    schema: {
      $ref: getSchemaPath(ValidateBulkDeleteResponseDto),
    },
  })
  validateBulkDeleteSaleReceipts(
    @Body() bulkDeleteDto: BulkDeleteDto,
  ): Promise<ValidateBulkDeleteResponseDto> {
    return this.saleReceiptApplication.validateBulkDeleteSaleReceipts(
      bulkDeleteDto.ids,
    );
  }

  @Post('bulk-delete')
  @RequireRolePermission('Delete', AbilitySubject.SaleReceipt)
  @ApiOperation({ summary: 'Deletes multiple sale receipts.' })
  @ApiResponse({
    status: 200,
    description: 'Sale receipts deleted successfully',
  })
  bulkDeleteSaleReceipts(@Body() bulkDeleteDto: BulkDeleteDto): Promise<void> {
    return this.saleReceiptApplication.bulkDeleteSaleReceipts(
      bulkDeleteDto.ids,
      { skipUndeletable: bulkDeleteDto.skipUndeletable ?? false },
    );
  }

  @Post()
  @RequireRolePermission('Create', AbilitySubject.SaleReceipt)
  @ApiOperation({ summary: 'Create a new sale receipt.' })
  createSaleReceipt(@Body() saleReceiptDTO: CreateSaleReceiptDto) {
    return this.saleReceiptApplication.createSaleReceipt(saleReceiptDTO);
  }

  @Post(':id/mail')
  @RequireRolePermission('Edit', AbilitySubject.SaleReceipt)
  @HttpCode(200)
  @ApiOperation({ summary: 'Send the sale receipt mail.' })
  @ApiParam({
    name: 'id',
    required: true,
    type: Number,
    description: 'The sale receipt id',
  })
  sendSaleReceiptMail(
    @Param('id', ParseIntPipe) id: number,
    @Body() messageOpts: SaleReceiptMailOptsDTO,
  ) {
    return this.saleReceiptApplication.sendSaleReceiptMail(id, messageOpts);
  }

  @Get('state')
  @RequireRolePermission('View', AbilitySubject.SaleReceipt)
  @ApiOperation({ summary: 'Retrieves the sale receipt state.' })
  @ApiResponse({
    status: 200,
    description: 'The sale receipt has been retrieved.',
    schema: {
      $ref: getSchemaPath(SaleReceiptStateResponseDto),
    },
  })
  getSaleReceiptState() {
    return this.saleReceiptApplication.getSaleReceiptState();
  }

  @Get(':id/mail')
  @RequireRolePermission('View', AbilitySubject.SaleReceipt)
  @HttpCode(200)
  @ApiOperation({ summary: 'Retrieves the sale receipt mail.' })
  @ApiParam({
    name: 'id',
    required: true,
    type: Number,
    description: 'The sale receipt id',
  })
  getSaleReceiptMail(@Param('id', ParseIntPipe) id: number) {
    return this.saleReceiptApplication.getSaleReceiptMail(id);
  }

  @Put(':id')
  @RequireRolePermission('Edit', AbilitySubject.SaleReceipt)
  @ApiOperation({ summary: 'Edit the given sale receipt.' })
  @ApiParam({
    name: 'id',
    required: true,
    type: Number,
    description: 'The sale receipt id',
  })
  editSaleReceipt(
    @Param('id', ParseIntPipe) id: number,
    @Body() saleReceiptDTO: EditSaleReceiptDto,
  ) {
    return this.saleReceiptApplication.editSaleReceipt(id, saleReceiptDTO);
  }

  @Get(':id')
  @RequireRolePermission('View', AbilitySubject.SaleReceipt)
  @ApiOperation({ summary: 'Retrieves the sale receipt details.' })
  @ApiResponse({
    status: 200,
    description: 'The sale receipt details have been successfully retrieved.',
    content: {
      'application/json': {
        schema: { $ref: getSchemaPath(SaleReceiptResponseDto) },
      },
      'application/json+html': {
        schema: { $ref: getSchemaPath(SaleReceiptHtmlContentResponseDto) },
      },
    },
  })
  @ApiResponse({ status: 404, description: 'The sale receipt not found.' })
  @ApiParam({
    name: 'id',
    required: true,
    type: Number,
    description: 'The sale receipt id',
  })
  async getSaleReceipt(
    @Param('id', ParseIntPipe) id: number,
    @Headers('accept') acceptHeader: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (acceptHeader?.includes(AcceptType.ApplicationPdf)) {
      const [pdfContent] =
        await this.saleReceiptApplication.getSaleReceiptPdf(id);

      res.set({
        'Content-Type': 'application/pdf',
        'Content-Length': pdfContent.length,
      });
      res.send(pdfContent);
    } else if (acceptHeader?.includes(AcceptType.ApplicationTextHtml)) {
      const htmlContent =
        await this.saleReceiptApplication.getSaleReceiptHtml(id);

      return { htmlContent };
    } else {
      return this.saleReceiptApplication.getSaleReceipt(id);
    }
  }

  @Get()
  @RequireRolePermission('View', AbilitySubject.SaleReceipt)
  @ApiOperation({ summary: 'Retrieves the sale receipts paginated list' })
  @ApiResponse({
    status: 200,
    description: '',
    schema: {
      allOf: [
        { $ref: getSchemaPath(PaginatedResponseDto) },
        {
          properties: {
            data: {
              type: 'array',
              items: { $ref: getSchemaPath(SaleReceiptResponseDto) },
            },
          },
        },
      ],
    },
  })
  getSaleReceipts(@Query() filterDTO: GetSaleReceiptsQueryDto) {
    return this.saleReceiptApplication.getSaleReceipts(filterDTO);
  }

  @Delete(':id')
  @RequireRolePermission('Delete', AbilitySubject.SaleReceipt)
  @ApiOperation({ summary: 'Delete the given sale receipt.' })
  @ApiParam({
    name: 'id',
    required: true,
    type: Number,
    description: 'The sale receipt id',
  })
  deleteSaleReceipt(@Param('id', ParseIntPipe) id: number) {
    return this.saleReceiptApplication.deleteSaleReceipt(id);
  }

  @Post(':id/close')
  @RequireRolePermission('Edit', AbilitySubject.SaleReceipt)
  @ApiOperation({ summary: 'Close the given sale receipt.' })
  @ApiParam({
    name: 'id',
    required: true,
    type: Number,
    description: 'The sale receipt id',
  })
  closeSaleReceipt(@Param('id', ParseIntPipe) id: number) {
    return this.saleReceiptApplication.closeSaleReceipt(id);
  }
}
