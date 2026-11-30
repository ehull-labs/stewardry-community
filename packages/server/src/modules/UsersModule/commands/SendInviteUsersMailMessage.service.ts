import * as path from 'path';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ModelObject } from 'objection';
import {
  STEWARDRY_LOGO_CID,
  renderUserInviteEmail,
} from '@bigcapital/email-components';
import { Mail } from '@/modules/Mail/Mail';
import { MailTransporter } from '@/modules/Mail/MailTransporter.service';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { UserInvite } from '../models/InviteUser.model';
import { TenantUser } from '@/modules/Tenancy/TenancyModels/models/TenantUser.model';

@Injectable()
export class SendInviteUsersMailMessage {
  constructor(
    private readonly mailTransporter: MailTransporter,
    private readonly tenancyContext: TenancyContext,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Sends invite mail to the given email.
   * @param {ModelObject<TenantUser>} user
   * @param {ModelObject<UserInvite>} invite
   */
  async sendInviteMail(
    fromUser: ModelObject<TenantUser>,
    invite: ModelObject<UserInvite>,
  ) {
    const tenant = await this.tenancyContext.getTenant(true);
    const baseURL = this.configService.get('app.baseUrl');
    const organizationName = tenant.metadata.name;
    const inviterName = [fromUser.firstName, fromUser.lastName]
      .filter(Boolean)
      .join(' ');
    const { html, text } = await renderUserInviteEmail({
      inviterName,
      inviterEmail: fromUser.email,
      organizationName,
      acceptUrl: `${baseURL}/auth/invite/${invite.token}/accept`,
    });

    const mail = new Mail()
      .setSubject(
        `${fromUser.firstName} has invited you to join ${organizationName} on Stewardry`,
      )
      .setTo(invite.email)
      .setContent(html)
      .setText(text)
      .setAttachments([
        {
          filename: 'stewardry.png',
          path: path.join(global.__images_dirname, '/stewardry-mail.png'),
          cid: STEWARDRY_LOGO_CID,
        },
      ]);
    // Awaited so a failed send rejects here, inside the mail job, instead of
    // escaping as an unhandled rejection that takes the server down.
    await this.mailTransporter.send(mail);
  }
}
