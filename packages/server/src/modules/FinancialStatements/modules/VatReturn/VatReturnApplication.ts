import { Injectable } from '@nestjs/common';
import { VatReturnService } from './VatReturnService';
import { VatReturnQueryDto } from './dtos/VatReturnQuery.dto';

@Injectable()
export class VatReturnApplication {
  constructor(private readonly vatReturnService: VatReturnService) {}

  /**
   * The nine VAT return boxes for a period.
   * @param {VatReturnQueryDto} query
   */
  public boxes(query: VatReturnQueryDto) {
    return this.vatReturnService.vatReturn(query);
  }
}
