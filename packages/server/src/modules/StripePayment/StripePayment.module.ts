import { forwardRef, Module } from '@nestjs/common';
import { StripePaymentApplication } from './StripePaymentApplication';
import { SeedStripeAccountsOnConnectedSubscriber } from './subscribers/SeedStripeAccounts';
import { StripeWebhooksSubscriber } from './subscribers/StripeWebhooksSubscriber';
import { StripeIntegrationController } from './StripePayment.controller';
import { StripePaymentWebhooksController } from './StripePaymentWebhooks.controller';
import { StripePaymentService } from './StripePaymentService';
import { ConnectStripeAccountService } from './ConnectStripeAccount.service';
import { RefreshStripeAccountService } from './RefreshStripeAccount.service';
import { AccountsModule } from '../Accounts/Accounts.module';
import { CreatePaymentReceiveStripePayment } from './CreatePaymentReceivedStripePayment';
import { SaleInvoicesModule } from '../SaleInvoices/SaleInvoices.module';
import { PaymentsReceivedModule } from '../PaymentReceived/PaymentsReceived.module';
import { TenancyModule } from '../Tenancy/Tenancy.module';

@Module({
  imports: [
    TenancyModule,
    AccountsModule,
    PaymentsReceivedModule,
    forwardRef(() => SaleInvoicesModule),
  ],
  providers: [
    StripePaymentService,
    ConnectStripeAccountService,
    RefreshStripeAccountService,
    StripePaymentApplication,
    CreatePaymentReceiveStripePayment,
    SeedStripeAccountsOnConnectedSubscriber,
    StripeWebhooksSubscriber,
  ],
  exports: [StripePaymentService],
  controllers: [StripeIntegrationController, StripePaymentWebhooksController],
})
export class StripePaymentModule {}
