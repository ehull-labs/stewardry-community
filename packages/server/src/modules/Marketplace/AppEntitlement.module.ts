import { Module } from '@nestjs/common';
import { AppEntitlementService } from './commands/AppEntitlement.service';
import { InstallationEntitlementService } from './commands/InstallationEntitlement.service';

/**
 * The app entitlement checks on their own, so authentication and webhook
 * delivery can use them without pulling in the whole marketplace. One
 * instance, so there is one cache of answers per process.
 */
@Module({
  providers: [AppEntitlementService, InstallationEntitlementService],
  exports: [AppEntitlementService, InstallationEntitlementService],
})
export class AppEntitlementModule {}
