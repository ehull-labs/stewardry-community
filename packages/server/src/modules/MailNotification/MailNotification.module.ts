import { Module } from '@nestjs/common';
import { ContactMailNotification } from './ContactMailNotification';
import { BusinessEmailSender } from './BusinessEmailSender.service';
import { BusinessEmailLogo } from './BusinessEmailLogo.service';
import { MailTenancyModule } from '../MailTenancy/MailTenancy.module';
import { TenancyModule } from '../Tenancy/Tenancy.module';

@Module({
  imports: [TenancyModule, MailTenancyModule],
  providers: [ContactMailNotification, BusinessEmailSender, BusinessEmailLogo],
  exports: [ContactMailNotification, BusinessEmailSender, BusinessEmailLogo],
})
export class MailNotificationModule {}
