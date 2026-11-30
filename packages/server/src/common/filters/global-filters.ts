import { Provider } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { UnexpectedErrorFilter } from './unexpected-error.filter';
import { ServiceErrorFilter } from './service-error.filter';
import { ModelHasRelationsFilter } from './model-has-relations.filter';

/**
 * The application's global exception filters, in registration order.
 *
 * **The order is load-bearing and it reads backwards.** Nest reverses the
 * global filter list before matching, so the filter registered *first* is
 * consulted *last*. `UnexpectedErrorFilter` is `@Catch()` with no
 * argument — it matches every exception — so it has to be registered first, or it would
 * claim `ServiceError` before `ServiceErrorFilter` ever saw it and collapse
 * 323 typed API error responses into bare 500s.
 *
 * Both ways of being wrong are quiet:
 *
 * - Catch-all registered last → it wins everything → the API's error contract
 *   breaks, loudly enough to notice.
 * - Catch-all missing or shadowed → nothing reaches Sentry → a project that
 *   reports zero errors, which looks exactly like a healthy server.
 *
 * The second is why this array exists as one exported thing rather than three
 * entries spread through `App.module.ts`: `global-filters.spec.ts` asserts the
 * routing against *this* array, so the test covers what production registers
 * instead of a copy of it that can drift.
 */
export const GLOBAL_EXCEPTION_FILTERS: Provider[] = [
  {
    provide: APP_FILTER,
    useClass: UnexpectedErrorFilter,
  },
  {
    provide: APP_FILTER,
    useClass: ServiceErrorFilter,
  },
  {
    provide: APP_FILTER,
    useClass: ModelHasRelationsFilter,
  },
];
