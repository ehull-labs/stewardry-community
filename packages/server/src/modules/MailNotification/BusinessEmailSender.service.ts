import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Mail } from '../Mail/Mail';
import { TenancyContext } from '../Tenancy/TenancyContext.service';

/**
 * Addresses a business email (invoice, estimate, receipt, payment received)
 * per ADR 0001: it is sent from Stewardry's own address under the name
 * "{Business} via Stewardry", and replies go to the business: to the
 * organisation's Reply-to email when one is set, otherwise to the user who
 * sent the email.
 *
 * Must run where the tenancy context is set (a request, or a mail job that
 * has restored organizationId and userId into CLS).
 */
@Injectable()
export class BusinessEmailSender {
  constructor(
    private readonly tenancyContext: TenancyContext,
    private readonly config: ConfigService,
  ) {}

  async address(mail: Mail): Promise<Mail> {
    const [metadata, user] = await Promise.all([
      this.tenancyContext.getTenantMetadata(),
      this.tenancyContext.getSystemUser(),
    ]);
    const { address } = this.config.get('mail.from');
    const businessName = displayName(metadata?.name);

    mail.setFrom({
      name: businessName ? `${businessName} via Stewardry` : 'Stewardry',
      address,
    });
    const replyTo = metadata?.replyToEmail || user?.email;
    if (replyTo) {
      mail.setReplyTo(replyTo);
    }
    return mail;
  }
}

/**
 * A business name made safe for a display name: control characters (CR/LF
 * above all) become spaces. Quoting is left to nodemailer, which encodes the
 * name when it is given as an address object.
 */
const displayName = (name?: string) =>
  (name || '')
    .replace(/[\u0000-\u001F\u007F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
