import { UnauthorizedException } from '@nestjs/common';
import { InstallationEntitlementService } from './InstallationEntitlement.service';

const APP = { slug: 'acme', requiresEntitlement: true };

const make = (installation: unknown, allowed = true) => {
  const appEntitlement = {
    assertAllowed: jest.fn(async () => {
      if (!allowed) throw new Error('APP_NOT_ENTITLED');
    }),
    isAllowed: jest.fn(async () => allowed),
  };
  const model = {
    query: () => ({
      findById: () => ({ withGraphFetched: async () => installation }),
    }),
  };
  return {
    service: new InstallationEntitlementService(
      appEntitlement as any,
      model as any,
    ),
    appEntitlement,
  };
};

describe('InstallationEntitlementService', () => {
  const active = { tenantId: 7, status: 'active', app: APP };

  it("asks about the installation's app", async () => {
    const { service, appEntitlement } = make(active);
    await service.assertAllowed('org-7', 7, 11);
    expect(appEntitlement.assertAllowed).toHaveBeenCalledWith('org-7', APP);
    await expect(service.isAllowed('org-7', 7, 11)).resolves.toBe(true);
  });

  it('passes on a refusal', async () => {
    const { service } = make(active, false);
    await expect(service.assertAllowed('org-7', 7, 11)).rejects.toThrow(
      'APP_NOT_ENTITLED',
    );
    await expect(service.isAllowed('org-7', 7, 11)).resolves.toBe(false);
  });

  it.each([
    ['missing', undefined],
    ['suspended', { ...active, status: 'suspended' }],
    ['uninstalled', { ...active, status: 'uninstalled' }],
    ["another organisation's", { ...active, tenantId: 8 }],
  ])('refuses an installation that is %s', async (_, installation) => {
    const { service, appEntitlement } = make(installation);
    await expect(service.assertAllowed('org-7', 7, 11)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(service.isAllowed('org-7', 7, 11)).resolves.toBe(false);
    expect(appEntitlement.assertAllowed).not.toHaveBeenCalled();
  });
});
