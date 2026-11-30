import { ApiProperty } from '@nestjs/swagger';

export class ConnectStripeAccountResponseDto {
  @ApiProperty({
    description: 'Stripe-hosted onboarding URL to send the business to',
    example: 'https://connect.stripe.com/setup/s/acct_123/abc',
  })
  url: string;
}
