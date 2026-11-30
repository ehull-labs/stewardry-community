import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { ClsService } from 'nestjs-cls';
import { Observable, tap } from 'rxjs';
import { CLS_API_KEY_ID, CLS_API_KEY_SCOPES } from '@/common/types/Scopes';
import { ApiKeyUsageLogService } from './ApiKeyUsageLog.service';

/**
 * Records every call made with an api key into that key's rolling usage log.
 *
 * It records failures as well as successes, which is most of the point: a key
 * being refused for a missing scope is the signal that an integration is
 * asking for something it was not granted, and that is precisely what is worth
 * seeing while the scope gate is being tightened.
 *
 * JWT traffic sets no api key in CLS and is therefore never recorded — this is
 * a log of what credentials are doing, not a request log of the whole app.
 */
@Injectable()
export class ApiKeyUsageInterceptor implements NestInterceptor {
  constructor(
    private readonly clsService: ClsService,
    private readonly usageLog: ApiKeyUsageLogService,
  ) {}

  /**
   * Records the outcome of an api-key request once it has resolved.
   * @param {ExecutionContext} context - The execution context.
   * @param {CallHandler} next - The next handler.
   * @returns {Observable<any>}
   */
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const apiKeyId = this.clsService.get<number>(CLS_API_KEY_ID);

    if (!apiKeyId) {
      return next.handle();
    }
    const http = context.switchToHttp();
    const request = http.getRequest();
    const scopes = this.clsService.get<string[] | null>(CLS_API_KEY_SCOPES);

    const record = (status: number) => {
      this.usageLog.record(apiKeyId, {
        at: new Date().toISOString(),
        method: request?.method ?? '',
        route: request?.route?.path ?? request?.url ?? '',
        status,
        // What the key held at the time, so a later scope change does not
        // rewrite the history of what a call was allowed under.
        scope:
          scopes === null || scopes === undefined ? null : scopes.join(' '),
      });
    };

    return next.handle().pipe(
      tap({
        next: () => record(http.getResponse()?.statusCode ?? 200),
        error: (error) => record(error?.status ?? error?.statusCode ?? 500),
      }),
    );
  }
}
