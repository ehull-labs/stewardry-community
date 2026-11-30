import { Inject, Injectable } from '@nestjs/common';
import { TransformerInjectable } from '@/modules/Transformer/TransformerInjectable.service';
import { MarketplaceApp } from '../models/MarketplaceApp.model';
import { MarketplaceAppTransformer } from './MarketplaceApp.transformer';
import { GetMarketplaceAppsQueryDto } from '../dtos/GetMarketplaceAppsQuery.dto';
import { MARKETPLACE_APPS_PAGE_SIZE } from '../constants';

@Injectable()
export class GetMarketplaceAppsService {
  constructor(
    private readonly transformer: TransformerInjectable,

    @Inject(MarketplaceApp.name)
    private readonly marketplaceAppModel: typeof MarketplaceApp,
  ) {}

  /**
   * Retrieves the published marketplace apps of the public directory.
   * Draft, in-review and suspended apps are never listed.
   * @param {GetMarketplaceAppsQueryDto} query - Directory filter.
   * @returns {Promise<{ data: Record<string, any>[]; pagination: Record<string, any> }>}
   */
  public async getMarketplaceApps(query: GetMarketplaceAppsQueryDto) {
    const page = query?.page || 1;
    const pageSize = query?.pageSize || MARKETPLACE_APPS_PAGE_SIZE;
    const search = query?.search?.trim();

    const { results, pagination } = await this.marketplaceAppModel
      .query()
      .onBuild((builder) => {
        builder.modify('published');

        if (search) {
          builder.where((subQuery) => {
            subQuery.where('name', 'like', `%${search}%`);
            subQuery.orWhere('slug', 'like', `%${search}%`);
            subQuery.orWhere('publisherName', 'like', `%${search}%`);
            subQuery.orWhere('shortDescription', 'like', `%${search}%`);
          });
        }
        builder.orderBy('publishedAt', 'desc');
      })
      .pagination(page - 1, pageSize);

    const data = await this.transformer.transform(
      results,
      new MarketplaceAppTransformer(),
    );
    return { data, pagination };
  }
}
