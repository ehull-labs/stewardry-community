import { ApiProperty } from '@nestjs/swagger';

export class WebhookEventDto {
  @ApiProperty({
    description: 'The event name a subscription stores.',
    example: 'onSaleInvoiceCreated',
  })
  name: string;

  @ApiProperty({
    description: 'The registry group the event belongs to.',
    example: 'saleInvoice',
  })
  group: string;

  @ApiProperty({
    description: 'Dotted path of the event inside the registry.',
    example: 'saleInvoice.onCreated',
  })
  key: string;
}

export class WebhookSubscriptionDto {
  @ApiProperty({ description: 'The subscription id.', example: 1 })
  id: number;

  @ApiProperty({ description: 'The subscribed event name.' })
  eventName: string;

  @ApiProperty({ description: 'The endpoint receiving the event payload.' })
  targetUrl: string;

  @ApiProperty({ description: 'Whether the subscription is receiving events.' })
  active: boolean;

  @ApiProperty({
    description: 'Failed deliveries since the last successful one.',
    example: 0,
  })
  consecutiveFailures: number;

  @ApiProperty({
    description: 'When the subscription was switched off automatically.',
    required: false,
    nullable: true,
  })
  disabledAt: Date | null;

  @ApiProperty({
    description: 'The app installation owning the subscription, if any.',
    required: false,
    nullable: true,
  })
  appInstallationId: number | null;

  @ApiProperty({ description: 'When the subscription was registered.' })
  createdAt: Date;
}

export class CreatedWebhookSubscriptionDto extends WebhookSubscriptionDto {
  @ApiProperty({
    description:
      'The secret used to sign deliveries. Returned once, at creation, and never again.',
    example: 'whsec_1a2b3c...',
  })
  signingSecret: string;
}

export class WebhookDeliveryDto {
  @ApiProperty({ description: 'The delivery id.', example: 1 })
  id: number;

  @ApiProperty({ description: 'The subscription this delivery belongs to.' })
  subscriptionId: number;

  @ApiProperty({ description: 'The delivered event name.' })
  eventName: string;

  @ApiProperty({
    description: 'The sanitized event payload that was posted.',
    type: Object,
  })
  payload: Record<string, any>;

  @ApiProperty({
    description: 'The http status the endpoint answered with.',
    required: false,
    nullable: true,
  })
  responseStatus: number | null;

  @ApiProperty({
    description: 'The truncated response body.',
    required: false,
    nullable: true,
  })
  responseBody: string | null;

  @ApiProperty({ description: 'How many attempts were spent.', example: 1 })
  attempts: number;

  @ApiProperty({ required: false, nullable: true })
  deliveredAt: Date | null;

  @ApiProperty({ required: false, nullable: true })
  failedAt: Date | null;

  @ApiProperty({ required: false, nullable: true })
  nextRetryAt: Date | null;

  @ApiProperty({ description: 'When the delivery was queued.' })
  createdAt: Date;
}

export class DeleteWebhookSubscriptionResponseDto {
  @ApiProperty({ description: 'The deleted subscription id.', example: 1 })
  id: number;

  @ApiProperty({ description: 'Always true when the delete succeeded.' })
  deleted: boolean;
}
