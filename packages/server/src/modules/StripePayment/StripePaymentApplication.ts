import { Injectable } from '@nestjs/common';
import { ConnectStripeAccountService } from './ConnectStripeAccount.service';
import { RefreshStripeAccountService } from './RefreshStripeAccount.service';

@Injectable()
export class StripePaymentApplication {
  constructor(
    private readonly connectStripeAccountService: ConnectStripeAccountService,
    private readonly refreshStripeAccountService: RefreshStripeAccountService,
  ) {}

  public connect() {
    return this.connectStripeAccountService.connect();
  }

  public refresh() {
    return this.refreshStripeAccountService.refresh();
  }
}
