import * as fs from 'fs';
import * as path from 'path';
import { TENANCY_MODELS } from '@/modules/Tenancy/TenancyModels/Tenancy.module';
import { getExportableService } from './decorators/ExportableModel.decorator';
import { getExportPermissionSubject } from './ExportPermissions';
import { resolveExportResource } from './ExportResources';

/**
 * The resources the webapp's export dialog offers, read from its source so a
 * resource added there without a server side fails here.
 */
const findFiles = (dir: string, pattern: RegExp): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return findFiles(file, pattern);
    return pattern.test(entry.name) ? [file] : [];
  });

const dialogResources = (): string[] => {
  const constants = fs.readFileSync(
    path.resolve(
      __dirname,
      '../../../../webapp/src/containers/Dialogs/ExportDialog/constants.ts',
    ),
    'utf8',
  );
  return [...constants.matchAll(/value:\s*'([a-z_]+)'/g)].map((m) => m[1]);
};

describe('export resources', () => {
  beforeAll(async () => {
    // Exportable services register themselves when their module loads.
    const files = findFiles(
      path.resolve(__dirname, '..'),
      /Exportable[^.]*(\.service)?\.ts$/,
    );
    await Promise.all(files.map((file) => import(file)));
  });

  const resources = dialogResources();

  it('reads the export dialog resources', () => {
    expect(resources).toEqual(
      expect.arrayContaining(['sale_receipt', 'tax_rate', 'payment_receive']),
    );
  });

  describe.each(resources)('%s', (resource) => {
    const name = resolveExportResource(resource);

    it('resolves to a tenant model with exportable columns', () => {
      const model = TENANCY_MODELS.find((m) => m.name === name) as unknown as {
        meta?: { exportable?: boolean; columns?: object };
      };

      expect(model).toBeDefined();
      expect(model.meta?.exportable).toBe(true);
      expect(Object.keys(model.meta?.columns ?? {}).length).toBeGreaterThan(0);
    });

    it('has an exportable service registered', () => {
      expect(getExportableService(name)).toBeDefined();
    });

    it('is guarded by a View permission', () => {
      expect(getExportPermissionSubject(resource)).toBeDefined();
    });
  });
});
