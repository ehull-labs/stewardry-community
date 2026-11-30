import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ExpensesApplication } from './ExpensesApplication.service';
import { GetExpensesQueryDto } from './dtos/GetExpensesQuery.dto';
import {
  ApiExtraModels,
  ApiOperation,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { CreateExpenseDto, EditExpenseDto } from './dtos/Expense.dto';
import { PaginatedResponseDto } from '@/common/dtos/PaginatedResults.dto';
import { ExpenseResponseDto } from './dtos/ExpenseResponse.dto';
import { ApiCommonHeaders } from '@/common/decorators/ApiCommonHeaders';
import {
  BulkDeleteDto,
  ValidateBulkDeleteResponseDto,
} from '@/common/dtos/BulkDelete.dto';
import { RequirePermission } from '@/modules/Roles/RequirePermission.decorator';
import { PermissionGuard } from '@/modules/Roles/Permission.guard';
import { AuthorizationGuard } from '@/modules/Roles/Authorization.guard';
import { AbilitySubject } from '@/modules/Roles/Roles.types';
import { ExpenseAction } from './Expenses.types';
import { ScopeResource } from '@/modules/Auth/scopes/ScopeResource.decorator';
import { ApiScope } from '@/common/types/Scopes';
import {
  CreateMileageExpenseDto,
  EditMileageExpenseDto,
  MileageQuoteQueryDto,
  MileageQuoteResponseDto,
} from './mileage/MileageExpense.dto';
import {
  CreateUseOfHomeExpenseDto,
  EditUseOfHomeExpenseDto,
  UseOfHomeQuoteQueryDto,
  UseOfHomeQuoteResponseDto,
} from './use-of-home/UseOfHomeExpense.dto';

@Controller('expenses')
@ScopeResource({ read: ApiScope.ExpensesRead, write: ApiScope.ExpensesWrite })
@ApiTags('Expenses')
@ApiExtraModels(
  PaginatedResponseDto,
  ExpenseResponseDto,
  ValidateBulkDeleteResponseDto,
)
@ApiCommonHeaders()
@UseGuards(AuthorizationGuard, PermissionGuard)
export class ExpensesController {
  constructor(private readonly expensesApplication: ExpensesApplication) {}

  @Get('mileage/quote')
  @RequirePermission(ExpenseAction.Create, AbilitySubject.Expense)
  @ApiOperation({
    summary:
      'Works out the HMRC flat-rate mileage allowance for a journey, given what has already been claimed this tax year.',
  })
  @ApiResponse({ status: 200, type: MileageQuoteResponseDto })
  public quoteMileage(
    @Query() query: MileageQuoteQueryDto,
  ): Promise<MileageQuoteResponseDto> {
    return this.expensesApplication.quoteMileage(query);
  }

  @Post('mileage')
  @RequirePermission(ExpenseAction.Create, AbilitySubject.Expense)
  @ApiOperation({
    summary:
      'Records a business journey as an expense at the HMRC flat rate, one line per rate band, with the miles kept on each line.',
  })
  public createMileageExpense(@Body() dto: CreateMileageExpenseDto) {
    return this.expensesApplication.createMileageExpense(dto);
  }

  @Put('mileage/:id')
  @RequirePermission(ExpenseAction.Edit, AbilitySubject.Expense)
  @ApiOperation({
    summary:
      'Changes a mileage claim: its date, journey and miles. The allowance is worked out again at the rates for its tax year, given the miles of the other journeys claimed that year.',
  })
  public editMileageExpense(
    @Param('id', ParseIntPipe) expenseId: number,
    @Body() dto: EditMileageExpenseDto,
  ) {
    return this.expensesApplication.editMileageExpense(expenseId, dto);
  }

  @Get('use-of-home/quote')
  @RequirePermission(ExpenseAction.Create, AbilitySubject.Expense)
  @ApiOperation({
    summary:
      'Works out the HMRC flat-rate use of home amount for a month from the hours worked at home, and says whether the month is already claimed.',
  })
  @ApiResponse({ status: 200, type: UseOfHomeQuoteResponseDto })
  public quoteUseOfHome(
    @Query() query: UseOfHomeQuoteQueryDto,
  ): Promise<UseOfHomeQuoteResponseDto> {
    return this.expensesApplication.quoteUseOfHome(query);
  }

  @Post('use-of-home')
  @RequirePermission(ExpenseAction.Create, AbilitySubject.Expense)
  @ApiOperation({
    summary:
      'Claims use of home for a month at the HMRC flat rate, posted as an expense to the use of home account. One claim per month; sole traders and partnerships only.',
  })
  public createUseOfHomeExpense(@Body() dto: CreateUseOfHomeExpenseDto) {
    return this.expensesApplication.createUseOfHomeExpense(dto);
  }

  @Put('use-of-home/:id')
  @RequirePermission(ExpenseAction.Edit, AbilitySubject.Expense)
  @ApiOperation({
    summary:
      'Changes a use of home claim: its month, hours and payment details. The amount is worked out again.',
  })
  public editUseOfHomeExpense(
    @Param('id', ParseIntPipe) expenseId: number,
    @Body() dto: EditUseOfHomeExpenseDto,
  ) {
    return this.expensesApplication.editUseOfHomeExpense(expenseId, dto);
  }

  @Post('validate-bulk-delete')
  @RequirePermission(ExpenseAction.Delete, AbilitySubject.Expense)
  @ApiOperation({
    summary: 'Validate which expenses can be deleted and return the results.',
  })
  @ApiResponse({
    status: 200,
    description:
      'Validation completed with counts and IDs of deletable and non-deletable expenses.',
    schema: {
      $ref: getSchemaPath(ValidateBulkDeleteResponseDto),
    },
  })
  public validateBulkDeleteExpenses(
    @Body() bulkDeleteDto: BulkDeleteDto,
  ): Promise<ValidateBulkDeleteResponseDto> {
    return this.expensesApplication.validateBulkDeleteExpenses(
      bulkDeleteDto.ids,
    );
  }

  @Post('bulk-delete')
  @RequirePermission(ExpenseAction.Delete, AbilitySubject.Expense)
  @ApiOperation({ summary: 'Deletes multiple expenses.' })
  @ApiResponse({
    status: 200,
    description: 'Expenses deleted successfully',
  })
  public bulkDeleteExpenses(@Body() bulkDeleteDto: BulkDeleteDto) {
    return this.expensesApplication.bulkDeleteExpenses(bulkDeleteDto.ids, {
      skipUndeletable: bulkDeleteDto.skipUndeletable ?? false,
    });
  }

  /**
   * Create a new expense transaction.
   * @param {IExpenseCreateDTO} expenseDTO
   */
  @Post()
  @RequirePermission(ExpenseAction.Create, AbilitySubject.Expense)
  @ApiOperation({
    summary:
      'Create a new expense transaction. The response carries warnings when the expense was saved but should be looked at again.',
  })
  @ApiResponse({ status: 201, type: ExpenseResponseDto })
  public createExpense(@Body() expenseDTO: CreateExpenseDto) {
    return this.expensesApplication.createExpense(expenseDTO);
  }

  /**
   * Edit the given expense transaction.
   * @param {number} expenseId
   * @param {IExpenseEditDTO} expenseDTO
   */
  @Put(':id')
  @RequirePermission(ExpenseAction.Edit, AbilitySubject.Expense)
  @ApiOperation({
    summary:
      'Edit the given expense transaction. The response carries warnings when the expense was saved but should be looked at again.',
  })
  @ApiResponse({ status: 200, type: ExpenseResponseDto })
  public editExpense(
    @Param('id') expenseId: number,
    @Body() expenseDTO: EditExpenseDto,
  ) {
    return this.expensesApplication.editExpense(expenseId, expenseDTO);
  }

  /**
   * Delete the given expense transaction.
   * @param {number} expenseId
   */
  @Delete(':id')
  @RequirePermission(ExpenseAction.Delete, AbilitySubject.Expense)
  @ApiOperation({ summary: 'Delete the given expense transaction.' })
  public deleteExpense(@Param('id', ParseIntPipe) expenseId: number) {
    return this.expensesApplication.deleteExpense(expenseId);
  }

  /**
   * Publish the given expense transaction.
   * @param {number} expenseId
   */
  @Post(':id/publish')
  @RequirePermission(ExpenseAction.Edit, AbilitySubject.Expense)
  @ApiOperation({ summary: 'Publish the given expense transaction.' })
  public publishExpense(@Param('id') expenseId: number) {
    return this.expensesApplication.publishExpense(expenseId);
  }

  /**
   * Get the expense transaction details.
   */
  @Get()
  @RequirePermission(ExpenseAction.View, AbilitySubject.Expense)
  @ApiOperation({ summary: 'Get the expense transactions.' })
  @ApiResponse({
    status: 200,
    description: 'The item list has been successfully retrieved.',
    schema: {
      allOf: [
        { $ref: getSchemaPath(PaginatedResponseDto) },
        {
          properties: {
            data: {
              type: 'array',
              items: { $ref: getSchemaPath(ExpenseResponseDto) },
            },
          },
        },
      ],
    },
  })
  public getExpenses(@Query() filterDTO: GetExpensesQueryDto) {
    return this.expensesApplication.getExpenses(filterDTO);
  }

  /**
   * Get the expense transaction details.
   * @param {number} expenseId
   */
  @Get(':id')
  @RequirePermission(ExpenseAction.View, AbilitySubject.Expense)
  @ApiOperation({ summary: 'Get the expense transaction details.' })
  @ApiResponse({
    status: 200,
    description: 'The expense transaction have been successfully retrieved.',
    schema: {
      $ref: getSchemaPath(ExpenseResponseDto),
    },
  })
  public getExpense(@Param('id') expenseId: number) {
    return this.expensesApplication.getExpense(expenseId);
  }
}
