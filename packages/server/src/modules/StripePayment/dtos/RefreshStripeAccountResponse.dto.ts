import { ApiProperty } from '@nestjs/swagger';

export class RefreshStripeAccountResponseDto {
  @ApiProperty({ description: 'Whether the account can take card payments' })
  paymentEnabled: boolean;

  @ApiProperty({ description: 'Whether the account can pay out' })
  payoutEnabled: boolean;
}
