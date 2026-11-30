import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SyncAppListService } from './SyncAppList.service';

/**
 * Copies the app list every 15 minutes. `marketplace:app-list:sync` applies
 * it at once. Does nothing unless MARKETPLACE_APP_LIST_URL and
 * MARKETPLACE_APP_LIST_PUBLIC_KEY are both set.
 */
@Injectable()
export class SyncAppListJob {
  constructor(private readonly syncAppList: SyncAppListService) {}

  @Cron('*/15 * * * *')
  async syncAppListJob() {
    if (!this.syncAppList.isConfigured()) return;
    // sync() never throws: a failure is logged and the last copy kept.
    await this.syncAppList.sync();
  }
}
