import { Command } from 'nest-commander';
import { Injectable, INestApplicationContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import * as path from 'path';
import '@/utils/moment-mysql';
import { AppModule } from '@/modules/App/App.module';
import { SyncAppListService } from '@/modules/Marketplace/appList/SyncAppList.service';
import { BaseCommand } from './BaseCommand';

/**
 * Applies the signed app list now rather than at the next 15-minute sync,
 * e.g. right after an app is suspended.
 */
@Injectable()
@Command({
  name: 'marketplace:app-list:sync',
  description:
    'Fetch, verify and apply the signed app list (MARKETPLACE_APP_LIST_URL) now.',
})
export class MarketplaceAppListSyncCommand extends BaseCommand {
  constructor(configService: ConfigService) {
    super(configService);
  }

  async run(): Promise<void> {
    let app: INestApplicationContext;
    try {
      const serverRoot = process.cwd();
      global.__public_dirname = path.join(serverRoot, 'public');
      global.__static_dirname = path.join(serverRoot, 'static');
      global.__views_dirname = path.join(global.__static_dirname, '/views');
      global.__images_dirname = path.join(global.__static_dirname, '/images');

      app = await NestFactory.createApplicationContext(AppModule, {
        logger: ['error', 'warn'],
      });
      const result = await app
        .get(SyncAppListService, { strict: false })
        .sync();
      await app.close();

      if (!result.applied) {
        this.exit(`App list not applied: ${result.reason}`);
      }
      const line = (label: string, slugs: string[]) =>
        slugs.length ? `\n  ${label}: ${slugs.join(', ')}` : '';
      this.success(
        `App list issued ${result.issuedAt} applied.` +
          line('added', result.added) +
          line('updated', result.updated) +
          line('unlisted', result.unlisted) +
          line('suspended', result.suspended) +
          `\n  installations revoked: ${result.revokedInstallations}, narrowed: ${result.narrowedInstallations}` +
          line(
            'install url changed (existing keys not redelivered)',
            result.installUrlChanged,
          ),
      );
    } catch (error) {
      await app?.close().catch(() => undefined);
      this.exit(error);
    }
  }
}
