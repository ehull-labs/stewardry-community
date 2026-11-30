import { Command, Option } from 'nest-commander';
import { Injectable, INestApplicationContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import * as path from 'path';
import '@/utils/moment-mysql';
import { AppModule } from '@/modules/App/App.module';
import { OrganizationArchiveService } from '@/modules/OrganizationArchive/OrganizationArchive.service';
import { OrganizationArchiveResult } from '@/modules/OrganizationArchive/OrganizationArchive.types';
import { BaseCommand } from './BaseCommand';

interface OrganizationOptions {
  org?: string;
}

/** Shared by both commands: boots the application and calls its service. */
abstract class OrganizationArchiveCommand extends BaseCommand {
  constructor(configService: ConfigService) {
    super(configService);
  }

  protected abstract act(
    service: OrganizationArchiveService,
    organizationId: string,
  ): Promise<OrganizationArchiveResult>;

  async run(_: string[], options: OrganizationOptions): Promise<void> {
    if (!options.org) {
      this.exit('Pass --org <organizationId>.');
    }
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
      const { message } = await this.act(
        app.get(OrganizationArchiveService, { strict: false }),
        options.org,
      );
      await app.close();
      this.success(message);
    } catch (error) {
      this.exit(error);
    }
  }
}

@Injectable()
@Command({
  name: 'organizations:archive',
  description:
    'Dump an organisation to storage and drop its database: --org <organizationId>.',
})
export class OrganizationsArchiveCommand extends OrganizationArchiveCommand {
  @Option({
    flags: '-o, --org <organizationId>',
    description: 'The organisation id, as `tenants:list` shows it.',
  })
  parseOrg(value: string): string {
    return value.trim();
  }

  protected act(service: OrganizationArchiveService, organizationId: string) {
    return service.archive(organizationId);
  }
}

@Injectable()
@Command({
  name: 'organizations:restore',
  description:
    'Restore an archived organisation from storage: --org <organizationId>.',
})
export class OrganizationsRestoreCommand extends OrganizationArchiveCommand {
  @Option({
    flags: '-o, --org <organizationId>',
    description: 'The organisation id, as `tenants:list --all` shows it.',
  })
  parseOrg(value: string): string {
    return value.trim();
  }

  protected act(service: OrganizationArchiveService, organizationId: string) {
    return service.restore(organizationId);
  }
}
