import { Command } from 'nest-commander';
import { Injectable, INestApplicationContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import * as path from 'path';
import '@/utils/moment-mysql';
import { AppModule } from '@/modules/App/App.module';
import { MarketplaceApp } from '@/modules/Marketplace/models/MarketplaceApp.model';
import { RedeliverInstallationKeyService } from '@/modules/Marketplace/commands/RedeliverInstallationKey.service';
import { BaseCommand } from './BaseCommand';

/**
 * Sends an app a fresh key for every active installation of it, each minted
 * in the installation's own organisation. Old keys are revoked only where the
 * app accepted the new one. For installations made before the app had an
 * install url, or after the url moved.
 */
@Injectable()
@Command({
  name: 'marketplace:deliver-keys',
  arguments: '<slug>',
  description:
    'Send the app a fresh key for each active installation, at its install url.',
})
export class MarketplaceDeliverKeysCommand extends BaseCommand {
  constructor(configService: ConfigService) {
    super(configService);
  }

  async run([slug]: string[]): Promise<void> {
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
      const model = app.get<typeof MarketplaceApp>(MarketplaceApp.name, {
        strict: false,
      });
      const listing = await model.query().findOne({ slug });
      if (!listing) {
        await app.close();
        this.exit(`There is no app "${slug}".`);
      }
      const result = await app
        .get(RedeliverInstallationKeyService, { strict: false })
        .redeliverForApp(listing.id);
      await app.close();

      const failures = result.installations
        .filter((item) => !item.delivered)
        .map(
          (item) => `\n  installation ${item.installationId}: ${item.reason}`,
        )
        .join('');
      const summary =
        `${slug}: ${result.delivered} delivered, ${result.failed} not delivered.` +
        failures;
      if (result.failed > 0) this.exit(summary);
      else this.success(summary);
    } catch (error) {
      await app?.close().catch(() => undefined);
      this.exit(error);
    }
  }
}
