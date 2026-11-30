import { Injectable, Logger } from '@nestjs/common';
import { MailAttachmentContent } from '../Mail/Mail.types';

export const BUSINESS_LOGO_CID = 'business_logo';

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 5000;
const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

export interface EmbeddedLogo {
  /** `cid:business_logo` when embedded; undefined → show the wordmark. */
  logoSrc?: string;
  attachments: MailAttachmentContent[];
}

/**
 * Puts the business's logo inside a business email as an inline attachment.
 *
 * The logo is stored privately, and the only URL the app has for it is a
 * presigned one that expires within minutes, so a linked logo is broken by the
 * time most clients open the email. Instead the bytes are fetched once, at
 * send time, and attached with a content ID. If anything goes wrong the email
 * still goes out, showing the business name as a wordmark.
 */
@Injectable()
export class BusinessEmailLogo {
  private readonly logger = new Logger(BusinessEmailLogo.name);

  /** Overridable in tests. */
  fetchLogo: (url: string) => Promise<Response> = (url) =>
    fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });

  async embed(logoUri?: string | null): Promise<EmbeddedLogo> {
    if (!logoUri) return { attachments: [] };
    try {
      const response = await this.fetchLogo(logoUri);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const contentType = (response.headers.get('content-type') || '')
        .split(';')[0]
        .trim()
        .toLowerCase();
      const extension = EXTENSIONS[contentType];
      if (!extension) throw new Error(`not an image (${contentType})`);

      const content = Buffer.from(await response.arrayBuffer());
      if (content.length === 0 || content.length > MAX_LOGO_BYTES) {
        throw new Error(`unusable size (${content.length} bytes)`);
      }
      return {
        logoSrc: `cid:${BUSINESS_LOGO_CID}`,
        attachments: [
          {
            filename: `logo.${extension}`,
            content,
            contentType,
            cid: BUSINESS_LOGO_CID,
          },
        ],
      };
    } catch (error) {
      this.logger.warn(
        `Business logo not embedded, using the wordmark: ${error?.message}`,
      );
      return { attachments: [] };
    }
  }
}
