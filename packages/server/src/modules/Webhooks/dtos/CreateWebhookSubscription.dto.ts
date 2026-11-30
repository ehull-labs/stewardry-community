import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';

export class CreateWebhookSubscriptionDto {
  @IsString()
  @MaxLength(255)
  @ApiProperty({
    description:
      'The event to subscribe to, one of the names returned by GET /webhooks/events.',
    example: 'onSaleInvoiceCreated',
  })
  eventName: string;

  @IsString()
  @MaxLength(2048)
  @ApiProperty({
    description:
      'The https endpoint the event payload is posted to. Must be publicly routable.',
    example: 'https://example.com/hooks/bigcapital',
  })
  targetUrl: string;
}
