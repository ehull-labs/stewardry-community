import { SetMetadata } from '@nestjs/common';
import { ApiScope } from '@/common/types/Scopes';

export const REQUIRED_SCOPE_KEY = 'requiredScope';

/**
 * Decorator to specify the API scope an api-key request must hold to reach the
 * route. It only narrows api-key traffic; JWT (first-party webapp) requests
 * carry no scopes and are never blocked by it.
 * @param scope - The scope required by the route (e.g. ApiScope.InvoicesWrite).
 * @example
 * ```typescript
 * @RequireScope(ApiScope.InvoicesWrite)
 * @Post()
 * async createInvoice(@Body() dto: CreateSaleInvoiceDto) { ... }
 *
 * @RequireScope(ApiScope.InvoicesRead)
 * @Get(':id')
 * async getInvoice(@Param('id') id: number) { ... }
 * ```
 */
export const RequireScope = (scope: ApiScope) =>
  SetMetadata(REQUIRED_SCOPE_KEY, scope);
