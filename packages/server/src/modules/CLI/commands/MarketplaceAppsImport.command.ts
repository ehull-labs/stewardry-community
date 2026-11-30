import { Command } from 'nest-commander';
import { Injectable, INestApplicationContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import * as fs from 'fs';
import * as path from 'path';
import '@/utils/moment-mysql';
import { AppModule } from '@/modules/App/App.module';
import { SyncAppListService } from '@/modules/Marketplace/appList/SyncAppList.service';
import { BaseCommand } from './BaseCommand';

/**
 * Registers the apps in a local manifest. For an instance with no app list,
 * so its apps can be installed without a catalogue provider.
 */
@Injectable()
@Command({
  name: 'marketplace:apps:import',
  arguments: '<manifest>',
  description:
    'Add or update the apps in a JSON manifest, in the app list format (see APP_LIST.md).',
})
export class MarketplaceAppsImportCommand extends BaseCommand {
  constructor(configService: ConfigService) {
    super(configService);
  }

  async run([manifest]: string[]): Promise<void> {
    let app: INestApplicationContext;
    try {
      const body = fs.readFileSync(path.resolve(manifest));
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
        .importManifest(body);
      await app.close();

      const line = (label: string, slugs: string[]) =>
        slugs.length ? `\n  ${label}: ${slugs.join(', ')}` : '';
      this.success(
        `Manifest imported.` +
          line('added', result.added) +
          line('updated', result.updated) +
          line('suspended', result.suspended) +
          `\n  installations revoked: ${result.revokedInstallations}, narrowed: ${result.narrowedInstallations}` +
          line(
            'install url changed (run marketplace:deliver-keys to send new keys)',
            result.installUrlChanged,
          ),
      );
    } catch (error) {
      await app?.close().catch(() => undefined);
      this.exit(error);
    }
  }
}
