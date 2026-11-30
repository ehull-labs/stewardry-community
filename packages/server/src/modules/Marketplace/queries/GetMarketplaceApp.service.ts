import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { TransformerInjectable } from '@/modules/Transformer/TransformerInjectable.service';
import { MarketplaceApp } from '../models/MarketplaceApp.model';
import { MarketplaceAppTransformer } from './MarketplaceApp.transformer';
import { ERRORS } from '../constants';

@Injectable()
export class GetMarketplaceAppService {
  constructor(
    private readonly transformer: TransformerInjectable,

    @Inject(MarketplaceApp.name)
    private readonly marketplaceAppModel: typeof MarketplaceApp,
  ) {}

  /**
   * Retrieves the given published marketplace app by its slug, the payload of
   * the install consent screen.
   * @param {string} slug - The app unique slug.
   * @returns {Promise<Record<string, any>>}
   * @throws {NotFoundException} If the app is missing or not published yet.
   */
  public async getMarketplaceApp(slug: string) {
    const app = await this.marketplaceAppModel
      .query()
      .modify('published')
      .findOne({ slug });

    if (!app) {
      throw new NotFoundException(
        'The marketplace app not found.',
        ERRORS.APP_NOT_FOUND,
      );
    }
    return this.transformer.transform(app, new MarketplaceAppTransformer());
  }
}
