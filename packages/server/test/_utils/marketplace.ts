import request = require('supertest');
import { faker } from '@faker-js/faker';
import { INestApplication } from '@nestjs/common';
import { SyncAppListService } from '../../src/modules/Marketplace/appList/SyncAppList.service';
import { MarketplaceApp } from '../../src/modules/Marketplace/models/MarketplaceApp.model';
import { OnboardedOrg } from './org';

const asUser = (
  app: INestApplication,
  org: OnboardedOrg,
  method: 'get' | 'post' | 'put',
  path: string,
) =>
  request(app.getHttpServer())
    [method](path)
    .set('Authorization', org.authorization)
    .set('organization-id', org.organizationId);

export const SCOPE = 'invoices:read';

export interface PublishedApp {
  id: number;
  slug: string;
}

export interface ListingOptions {
  requiresEntitlement?: boolean;
  launchIncludesUser?: boolean;
  launchIncludesManage?: boolean;
  launchUrl?: string;
  scopes?: string[];
}

const importListing = async (
  app: INestApplication,
  slug: string,
  {
    requiresEntitlement = false,
    launchIncludesUser = false,
    launchIncludesManage = false,
    launchUrl = 'https://app.example.test/open',
    scopes = [SCOPE],
  }: ListingOptions,
): Promise<PublishedApp> => {
  const manifest = {
    apps: [
      {
        slug,
        name: slug,
        publisher_name: 'Test Publisher',
        launch_url: launchUrl,
        scopes_requested: scopes,
        requires_entitlement: requiresEntitlement,
        launch_includes_user: launchIncludesUser,
        launch_includes_manage: launchIncludesManage,
        status: 'published',
      },
    ],
  };
  await app
    .get(SyncAppListService, { strict: false })
    .importManifest(Buffer.from(JSON.stringify(manifest)));
  const row = await app
    .get<typeof MarketplaceApp>(MarketplaceApp.name, { strict: false })
    .query()
    .findOne({ slug });
  return { id: row.id, slug };
};

/**
 * Registers a published app that can be installed and launched, as
 * `marketplace:apps:import` would. Listing flags are off unless asked for.
 */
export function publishApp(
  app: INestApplication,
  options: ListingOptions = {},
): Promise<PublishedApp> {
  const slug = `app-${faker.string.alphanumeric(12).toLowerCase()}`;
  return importListing(app, slug, options);
}

/** Imports the app's listing again with these settings, as a re-run would. */
export function setListing(
  app: INestApplication,
  published: PublishedApp,
  options: ListingOptions,
): Promise<PublishedApp> {
  return importListing(app, published.slug, options);
}

export const installApp = (
  app: INestApplication,
  org: OnboardedOrg,
  slug: string,
) =>
  asUser(app, org, 'post', `/marketplace/apps/${slug}/install`).send({
    scopes: [SCOPE],
  });

export const launchApp = (
  app: INestApplication,
  org: OnboardedOrg,
  installationId: number,
) =>
  asUser(
    app,
    org,
    'post',
    `/marketplace/installations/${installationId}/launch`,
  );

export const installedSlugs = async (
  app: INestApplication,
  org: OnboardedOrg,
): Promise<string[]> => {
  const res = await asUser(app, org, 'get', '/marketplace/installations');
  const rows = Array.isArray(res.body) ? res.body : res.body.data;
  return rows.map((row) => row.app?.slug);
};
