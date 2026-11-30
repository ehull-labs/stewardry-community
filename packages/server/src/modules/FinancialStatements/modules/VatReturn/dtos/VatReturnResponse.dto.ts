import { ApiProperty } from '@nestjs/swagger';

export class VatReturnResponseDto {
  @ApiProperty({ example: '2026-01-01' })
  fromDate: string;

  @ApiProperty({ example: '2026-03-31' })
  toDate: string;

  @ApiProperty({ enum: ['accrual', 'cash'] })
  basis: 'accrual' | 'cash';

  @ApiProperty({ description: 'Base currency of the figures', example: 'GBP' })
  currencyCode: string;

  @ApiProperty({ description: 'VAT due on sales and other outputs' })
  box1: number;

  @ApiProperty({
    description:
      'VAT due on acquisitions of goods from the EU (not modelled; 0)',
  })
  box2: number;

  @ApiProperty({ description: 'Total VAT due (box 1 + box 2)' })
  box3: number;

  @ApiProperty({ description: 'VAT reclaimed on purchases and other inputs' })
  box4: number;

  @ApiProperty({
    description:
      'Net VAT to pay or reclaim: the difference between boxes 3 and 4, always positive',
  })
  box5: number;

  @ApiProperty({
    description:
      'Total value of sales and other outputs excluding VAT, whole pounds',
  })
  box6: number;

  @ApiProperty({
    description:
      'Total value of purchases and other inputs excluding VAT, whole pounds',
  })
  box7: number;

  @ApiProperty({
    description: 'Total value of supplies of goods to the EU (not modelled; 0)',
  })
  box8: number;

  @ApiProperty({
    description:
      'Total value of acquisitions of goods from the EU (not modelled; 0)',
  })
  box9: number;
}
