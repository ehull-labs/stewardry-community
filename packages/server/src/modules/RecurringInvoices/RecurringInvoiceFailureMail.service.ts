import * as path from 'path';
import * as moment from 'moment';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  STEWARDRY_LOGO_CID,
  renderRecurringInvoiceFailedEmail,
} from '@bigcapital/email-components';
import { Mail } from '@/modules/Mail/Mail';
import { MailTransporter } from '@/modules/Mail/MailTransporter.service';
import { Customer } from '@/modules/Customers/models/Customer';
import { SystemUser } from '@/modules/System/models/SystemUser';
import { UserTenant } from '@/modules/System/models/UserTenant.model';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { TenantModelProxy } from '@/modules/System/models/TenantBaseModel';
import { RecurringInvoiceProfile } from './models/RecurringInvoiceProfile';

/**
 * Tells the organisation's owner, and only the owner, that a recurring
 * invoice couldn't be made and is paused.
 */
@Injectable()
export class RecurringInvoiceFailureMail {
  constructor(
    private readonly configService: ConfigService,
    private readonly mailTransporter: MailTransporter,
    private readonly tenancyContext: TenancyContext,

    @Inject(UserTenant.name)
    private readonly userTenantModel: typeof UserTenant,

    @Inject(SystemUser.name)
    private readonly systemUserModel: typeof SystemUser,

    @Inject(Customer.name)
    private readonly customerModel: TenantModelProxy<typeof Customer>,
  ) {}

  public async message(
    profile: RecurringInvoiceProfile,
    date: string,
    reason: string,
  ): Promise<Mail | null> {
    const tenant = await this.tenancyContext.getTenant(true);
    const owner = await this.userTenantModel
      .query()
      .findOne({ tenantId: tenant.id, role: 'owner' });
    if (!owner) return null;
    const user = await this.systemUserModel.query().findById(owner.userId);
    if (!user?.email) return null;

    const customer = await this.customerModel()
      .query()
      .findById(profile.customerId);
    const organizationName = tenant.metadata?.name || 'your organisation';
    const customerName = customer?.displayName || 'a customer';
    const baseUrl = this.configService.get('app.baseUrl');

    const { html, text } = await renderRecurringInvoiceFailedEmail({
      name: user.firstName || undefined,
      organizationName,
      customerName,
      occurrenceDate: moment(date, 'YYYY-MM-DD').format('D MMM YYYY'),
      reason,
      profileUrl: `${baseUrl}/recurring-invoices/${profile.id}`,
    });
    return new Mail()
      .setSubject(`A recurring invoice for ${customerName} is paused`)
      .setTo(user.email)
      .setContent(html)
      .setText(text)
      .setAttachments([
        {
          filename: 'stewardry.png',
          path: path.join(
            global.__static_dirname,
            '/images/stewardry-mail.png',
          ),
          cid: STEWARDRY_LOGO_CID,
        },
      ]);
  }

  public async send(
    profile: RecurringInvoiceProfile,
    date: string,
    reason: string,
  ): Promise<void> {
    const mail = await this.message(profile, date, reason);
    if (mail) await this.mailTransporter.send(mail);
  }
}
