export type IMailAttachment = MailAttachmentPath | MailAttachmentContent;

export interface MailAttachmentPath {
  filename: string;
  path: string;
  cid: string;
}
export interface MailAttachmentContent {
  filename: string;
  content: Buffer;
  /** Set for an image shown inline in the HTML as `cid:<cid>`. */
  cid?: string;
  contentType?: string;
}

/**
 * A plain address string, or a name and address that nodemailer quotes and
 * encodes itself (safe for names with commas, quotes or non-ASCII).
 */
export type MailAddress = string | { name: string; address: string };
