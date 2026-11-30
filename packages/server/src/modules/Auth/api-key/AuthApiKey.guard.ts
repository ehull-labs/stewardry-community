import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { ClsService } from 'nestjs-cls';
import {
  APP_ENTITLEMENT_EXEMPT_KEY,
  CLS_APP_ENTITLEMENT_EXEMPT,
} from './AppEntitlementExempt.decorator';

@Injectable()
export class ApiKeyAuthGuard extends AuthGuard('apiKey') {
  constructor(
    private readonly reflector: Reflector,
    private readonly clsService: ClsService,
  ) {
    super();
  }

  canActivate(context: ExecutionContext) {
    // The key is checked inside the passport strategy, which cannot see the
    // route, so the route's exemption reaches it through the request's CLS.
    this.clsService.set(
      CLS_APP_ENTITLEMENT_EXEMPT,
      Boolean(
        this.reflector.get<string>(
          APP_ENTITLEMENT_EXEMPT_KEY,
          context.getHandler(),
        ),
      ),
    );
    return super.canActivate(context);
  }
}
