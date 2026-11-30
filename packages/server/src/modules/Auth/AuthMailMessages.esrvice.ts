import { Injectable } from '@nestjs/common';
import * as path from 'path';
import { SystemUser } from '../System/models/SystemUser';
import { ModelObject } from 'objection';
import { ConfigService } from '@nestjs/config';
import { Mail } from '../Mail/Mail';
import { MailTransporter } from '../Mail/MailTransporter.service';
import {
  STEWARDRY_LOGO_CID,
  renderPasswordResetEmail,
  renderSignupConfirmationEmail,
} from '@bigcapital/email-components';

/** The Stewardry logo, attached inline to every account email. */
const stewardryLogoAttachment = () => ({
  filename: 'stewardry.png',
  path: path.join(global.__static_dirname, '/images/stewardry-mail.png'),
  cid: STEWARDRY_LOGO_CID,
});

const firstNameOf = (fullName: string) =>
  (fullName || '').trim().split(/\s+/)[0] || undefined;

@Injectable()
export class AuthenticationMailMesssages {
  constructor(
    private readonly configService: ConfigService,
    private readonly mailTransporter: MailTransporter,
  ) {}

  /**
   * Sends reset password message.
   * @param {ISystemUser} user - The system user.
   * @param {string} token - Reset password token.
   * @returns {Mail}
   */
  async resetPasswordMessage(
    user: ModelObject<SystemUser>,
    token: string,
  ): Promise<Mail> {
    const baseURL = this.configService.get('app.baseUrl');
    const { html, text } = await renderPasswordResetEmail({
      name: user.firstName || undefined,
      resetUrl: `${baseURL}/auth/reset_password/${token}`,
    });

    return new Mail()
      .setSubject('Reset your Stewardry password')
      .setTo(user.email)
      .setContent(html)
      .setText(text)
      .setAttachments([stewardryLogoAttachment()]);
  }

  async sendResetPasswordMail(user: ModelObject<SystemUser>, token: string) {
    const mail = await this.resetPasswordMessage(user, token);

    return this.mailTransporter.send(mail);
  }

  /**
   * Sends signup verification mail.
   * @param {string} email - Email address
   * @param {string} fullName - User name.
   * @param {string} token - Verification token.
   * @returns {Mail}
   */
  async signupVerificationMail(
    email: string,
    fullName: string,
    token: string,
  ): Promise<Mail> {
    const baseURL = this.configService.get('app.baseUrl');
    // Encoded so an address such as name+tag@example.com survives the query
    // string: a raw "+" is read back as a space and the confirmation fails.
    const verifyUrl =
      `${baseURL}/auth/email_confirmation` +
      `?token=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`;

    const { html, text } = await renderSignupConfirmationEmail({
      name: firstNameOf(fullName),
      verifyUrl,
    });

    return new Mail()
      .setSubject('Verify your email for Stewardry')
      .setTo(email)
      .setContent(html)
      .setText(text)
      .setAttachments([stewardryLogoAttachment()]);
  }

  async sendSignupVerificationMail(
    email: string,
    fullName: string,
    token: string,
  ) {
    const mail = await this.signupVerificationMail(email, fullName, token);
    return this.mailTransporter.send(mail);
  }
}
