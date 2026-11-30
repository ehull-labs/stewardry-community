import { MailAttachmentContent } from '../Mail/Mail.types';

export type {
  IMailAttachment,
  MailAttachmentPath,
  MailAttachmentContent,
} from '../Mail/Mail.types';

export interface AddressItem {
  label: string;
  mail: string;
  primary?: boolean;
}

export interface CommonMailOptions {
  from: Array<string>;
  subject: string;
  message: string;
  to: Array<string>;
  cc?: Array<string>;
  bcc?: Array<string>;
  formatArgs?: Record<string, any>;
  toOptions: Array<AddressItem>;
  fromOptions: Array<AddressItem>;
}

export interface CommonMailOptionsDTO extends Partial<CommonMailOptions> {}

/**
 * What rendering a business email adds to its mail options: the plain-text
 * part, and inline attachments such as the embedded logo.
 */
export interface RenderedBusinessEmail {
  text: string;
  inlineAttachments: MailAttachmentContent[];
}
