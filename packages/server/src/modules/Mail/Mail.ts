import { IMailAttachment, MailAddress } from './Mail.types';

export class Mail {
  subject: string = '';
  content: string = '';
  text: string;
  to: string | string[];
  cc: string | string[];
  bcc: string | string[];
  replyTo: string | string[];
  from: MailAddress = `${process.env.MAIL_FROM_NAME} ${process.env.MAIL_FROM_ADDRESS}`;
  attachments: IMailAttachment[];
  headers?: Record<string, string>;

  /**
   * Mail options.
   */
  public get mailOptions() {
    return {
      ...(this.headers ? { headers: this.headers } : {}),
      to: this.to,
      from: this.from,
      cc: this.cc,
      bcc: this.bcc,
      subject: this.subject,
      html: this.html,
      text: this.text,
      attachments: this.attachments,
      replyTo: this.replyTo,
    };
  }

  /**
   * Retrieves the html content of the mail.
   * @returns {string}
   */
  public get html() {
    return this.content;
  }

  /**
   * Set send mail to address.
   * @param {string} to -
   */
  setTo(to: string | string[]) {
    this.to = to;
    return this;
  }

  setCC(cc: string | string[]) {
    this.cc = cc;
    return this;
  }

  setBCC(bcc: string | string[]) {
    this.bcc = bcc;
    return this;
  }

  /**
   * Extra headers on the message, e.g. Postmark metadata that its bounce
   * webhook sends back.
   * @param {Record<string, string>} headers
   */
  setHeaders(headers: Record<string, string>) {
    this.headers = { ...(this.headers ?? {}), ...headers };
    return this;
  }

  setReplyTo(replyTo: string | string[]) {
    this.replyTo = replyTo;
    return this;
  }

  /**
   * Sets from address to the mail.
   * @param {string} from
   * @return {}
   */
  setFrom(from: MailAddress) {
    this.from = from;
    return this;
  }

  /**
   * Set attachments to the mail.
   * @param {IMailAttachment[]} attachments
   * @returns {Mail}
   */
  setAttachments(attachments: IMailAttachment[]) {
    this.attachments = attachments;
    return this;
  }

  /**
   * Set mail subject.
   * @param {string} subject
   */
  setSubject(subject: string) {
    this.subject = subject;
    return this;
  }

  setContent(content: string) {
    this.content = content;
    return this;
  }

  /**
   * Sets the plain-text part sent alongside the HTML.
   * @param {string} text
   */
  setText(text: string) {
    this.text = text;
    return this;
  }
}
