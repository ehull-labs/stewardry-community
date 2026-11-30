import { timingSafeEqual } from 'crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { TenantModel } from '@/modules/System/models/TenantModel';
import { UserTenant } from '@/modules/System/models/UserTenant.model';
import {
  POSTMARK_METADATA,
  RecordRecurringInvoiceBounceJob,
  RecordRecurringInvoiceBouncePayload,
  RecurringInvoicesQueue,
} from './constants';

/** The parts of a Postmark bounce webhook this reads. */
export interface PostmarkBounceEvent {
  /** Postmark's id for this bounce; the same bounce sent twice has one id. */
  ID?: number | string;
  RecordType?: string;
  Type?: string;
  Inactive?: boolean;
  Email?: string;
  Description?: string;
  Metadata?: Record<string, string>;
}

const camel = (key: string) =>
  key
    .replace(/[-_]+(\w)/g, (_m, c: string) => c.toUpperCase())
    .replace(/^\w/, (c) => c.toLowerCase());

/**
 * Reads a webhook body whether its keys arrive as Postmark sends them
 * (PascalCase, metadata keys as set) or camel-cased by a request transform.
 * @param {Record<string, any>} body
 * @returns {PostmarkBounceEvent}
 */
export function readPostmarkEvent(
  body: Record<string, any>,
): PostmarkBounceEvent {
  if (!body || typeof body !== 'object') return {};
  const field = (name: string) => body[name] ?? body[camel(name)];
  const metadata = (field('Metadata') ?? {}) as Record<string, string>;
  const meta = (key: string) => metadata[key] ?? metadata[camel(key)];
  return {
    ID: field('ID') ?? body.id,
    RecordType: field('RecordType'),
    Type: field('Type'),
    Inactive: field('Inactive'),
    Email: field('Email'),
    Description: field('Description'),
    Metadata: {
      [POSTMARK_METADATA.organizationId]: meta(
        POSTMARK_METADATA.organizationId,
      ),
      [POSTMARK_METADATA.saleInvoiceId]: meta(POSTMARK_METADATA.saleInvoiceId),
    },
  };
}

/** Bounces that mean the address won't take mail, as opposed to "try later". */
const HARD_BOUNCE_TYPES = new Set(['HardBounce', 'BadEmailAddress']);

const MAX_REASON_LENGTH = 500;

/**
 * Whether a Postmark event is a hard bounce: an address that won't take
 * mail. Soft and transient bounces (a full mailbox, a slow server) are left
 * to Postmark's own retries.
 * @param {PostmarkBounceEvent} event
 * @returns {boolean}
 */
export function isHardBounce(event: PostmarkBounceEvent): boolean {
  if (event?.RecordType !== 'Bounce') return false;
  return event.Inactive === true || HARD_BOUNCE_TYPES.has(event.Type ?? '');
}

/**
 * The reason recorded on the occurrence and sent to the owner.
 * @param {PostmarkBounceEvent} event
 * @returns {string}
 */
export function bounceReason(event: PostmarkBounceEvent): string {
  const to = event.Email ? ` to ${event.Email}` : '';
  const why = event.Description ? `: ${event.Description}` : '.';
  return `The invoice email${to} bounced${why}`.slice(0, MAX_REASON_LENGTH);
}

/**
 * Whether an `Authorization` header carries the webhook's password (HTTP
 * Basic auth; Postmark puts the credentials in the webhook URL). No token
 * configured means the webhook is off, and nothing is accepted.
 * @param {string | undefined} authorization
 * @param {string | undefined} token
 * @returns {boolean}
 */
export function isAuthorised(
  authorization: string | undefined,
  token: string | undefined,
): boolean {
  if (!token || !authorization?.startsWith('Basic ')) return false;
  const decoded = Buffer.from(authorization.slice(6), 'base64').toString();
  const password = decoded.slice(decoded.indexOf(':') + 1);
  const given = Buffer.from(password);
  const expected = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export type PostmarkBounceOutcome =
  | 'unauthorised'
  | 'ignored'
  | 'not_recurring'
  | 'queued';

/**
 * Takes Postmark's bounce webhook. A hard bounce on a recurring invoice's
 * email is queued to be recorded in its organisation, as a failed
 * occurrence (#102); anything else is acknowledged and ignored, so Postmark
 * doesn't retry it.
 */
@Injectable()
export class PostmarkBounces {
  private readonly logger = new Logger(PostmarkBounces.name);

  constructor(
    private readonly config: ConfigService,

    @InjectQueue(RecurringInvoicesQueue)
    private readonly queue: Queue,

    @Inject(TenantModel.name)
    private readonly tenantModel: typeof TenantModel,

    @Inject(UserTenant.name)
    private readonly userTenantModel: typeof UserTenant,
  ) {}

  public async receive(
    authorization: string | undefined,
    body: Record<string, any>,
  ): Promise<PostmarkBounceOutcome> {
    const event = readPostmarkEvent(body);
    const token = this.config.get<string>('mail.postmarkWebhookToken');
    if (!isAuthorised(authorization, token)) return 'unauthorised';
    if (!isHardBounce(event)) return 'ignored';

    const organizationId = event.Metadata?.[POSTMARK_METADATA.organizationId];
    const saleInvoiceId = Number(
      event.Metadata?.[POSTMARK_METADATA.saleInvoiceId],
    );
    // Only recurring invoices' emails carry the metadata.
    if (
      !organizationId ||
      !Number.isSafeInteger(saleInvoiceId) ||
      saleInvoiceId <= 0
    ) {
      return 'not_recurring';
    }
    const tenant = await this.tenantModel.query().findOne({ organizationId });
    if (!tenant) return 'not_recurring';

    const owner = await this.userTenantModel
      .query()
      .where('tenantId', tenant.id)
      .where('role', 'owner')
      .first();
    if (!owner) {
      this.logger.warn(
        `Bounce for organisation ${organizationId} has no owner to run as.`,
      );
      return 'not_recurring';
    }
    const payload: RecordRecurringInvoiceBouncePayload = {
      organizationId,
      userId: owner.userId,
      saleInvoiceId,
      reason: bounceReason(event),
    };
    await this.queue.add(RecordRecurringInvoiceBounceJob, payload, {
      // Postmark may send the same bounce twice; a later bounce (after Run
      // now sends the email again) has its own id.
      jobId: `bounce-${organizationId}-${saleInvoiceId}-${event.ID ?? Date.now()}`,
      removeOnComplete: 500,
      removeOnFail: 1000,
    });
    return 'queued';
  }
}
