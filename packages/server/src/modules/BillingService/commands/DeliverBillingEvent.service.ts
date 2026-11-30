import axios from 'axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BILLING_EVENT_HEADERS,
  BILLING_EVENT_TIMEOUT,
} from '../BillingService.constants';
import { BillingEventEnvelope } from '../BillingService.types';
import { billingSignatureHeaders } from '../BillingSignature';

/**
 * Posts one event to the billing service, signed with the shared secret.
 *
 * Throws on anything but a 2xx, which hands the job back to BullMQ for the
 * next attempt. The URL is the operator's own configuration, so unlike a
 * tenant webhook it is not checked against private addresses: a billing
 * service on the same network is the expected set-up.
 */
@Injectable()
export class DeliverBillingEventService {
  private readonly logger = new Logger(DeliverBillingEventService.name);

  constructor(private readonly configService: ConfigService) {}

  public async deliver(envelope: BillingEventEnvelope): Promise<void> {
    const url = this.configService.get<string>('billingService.url');
    const secret = this.configService.get<string>(
      'billingService.signingSecret',
    );
    if (!url || !secret) {
      // Configuration was removed after the event was queued.
      this.logger.warn(
        `Dropped billing event ${envelope.id}: no billing service configured.`,
      );
      return;
    }
    const rawBody = JSON.stringify(envelope);

    const response = await axios.post(url, rawBody, {
      headers: {
        'Content-Type': 'application/json',
        [BILLING_EVENT_HEADERS.Event]: envelope.type,
        [BILLING_EVENT_HEADERS.Delivery]: envelope.id,
        ...billingSignatureHeaders(secret, envelope.organization_id, rawBody),
      },
      timeout: BILLING_EVENT_TIMEOUT,
      maxRedirects: 0,
      responseType: 'text',
      transformResponse: [(data: unknown) => data],
      validateStatus: () => true,
    });
    if (response.status < 200 || response.status >= 300) {
      throw new Error(
        `The billing service answered ${response.status} to event ${envelope.id} (${envelope.type}).`,
      );
    }
  }
}
