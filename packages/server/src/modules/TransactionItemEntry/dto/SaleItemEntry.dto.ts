import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsOptional } from 'class-validator';
import { ItemEntryDto } from './ItemEntry.dto';

/**
 * A line on an invoice, quote, receipt or credit note. Unlike a purchase
 * line it may name no item: a free-text line, booked to its income account
 * (or the default income account) with no effect on stock. A free-text line
 * needs a description, which ItemsEntriesService.validateFreeTextEntries
 * checks.
 *
 * Declaring `itemId` here replaces ItemEntryDto's rules for it
 * (class-validator prefers a subclass's own rules of the same kind), so bills
 * and vendor credits, which use ItemEntryDto, still require an item.
 */
export class SaleItemEntryDto extends ItemEntryDto {
  @IsOptional()
  @IsInt()
  @ApiProperty({
    description:
      'The id of the item; left out or null for a free-text line, which has no item',
    example: 1,
    required: false,
    nullable: true,
  })
  itemId: number | null;
}
