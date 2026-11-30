import { BadRequestException, Injectable } from '@nestjs/common';
import { TenancyContext } from '@/modules/Tenancy/TenancyContext.service';
import { VatReturnRepository } from './VatReturnRepository';
import { calculateVatReturnBoxes, VatReturnBasis } from './VatReturnBoxes';
import { VatReturnQueryDto } from './dtos/VatReturnQuery.dto';
import { VatReturnResponseDto } from './dtos/VatReturnResponse.dto';

@Injectable()
export class VatReturnService {
  constructor(
    private readonly repository: VatReturnRepository,
    private readonly tenancyContext: TenancyContext,
  ) {}

  /**
   * Works out the VAT return boxes for the given period from the books.
   * @param {VatReturnQueryDto} query
   * @returns {Promise<VatReturnResponseDto>}
   */
  public async vatReturn(
    query: VatReturnQueryDto,
  ): Promise<VatReturnResponseDto> {
    const fromDate = query.fromDate.slice(0, 10);
    const toDate = query.toDate.slice(0, 10);

    if (fromDate > toDate) {
      throw new BadRequestException('fromDate must not be after toDate.');
    }
    const metadata = await this.tenancyContext.getTenantMetadata();
    const basis: VatReturnBasis =
      query.basis ?? (metadata?.vatScheme === 'cash' ? 'cash' : 'accrual');

    const documents = await this.repository.documents(fromDate, toDate);
    const boxes = calculateVatReturnBoxes(documents, {
      fromDate,
      toDate,
      basis,
    });
    return {
      fromDate,
      toDate,
      basis,
      currencyCode: metadata?.baseCurrency,
      ...boxes,
    };
  }
}
