import { DeliverWebhookService } from './DeliverWebhook.service';
import { PlanFeature } from '@/modules/PlanEntitlements/PlanEntitlements.service';

const make = (
  subscription: Record<string, unknown> | undefined,
  { enforced = true, hasApi = false } = {},
) => {
  const tenantHas = jest.fn(async () => hasApi);
  const service = new DeliverWebhookService(
    {
      query: () => ({ findById: async () => subscription }),
    } as any,
    {
      query: () => ({ findById: async () => ({ id: 3, subscriptionId: 9 }) }),
    } as any,
    { enforced: () => enforced, tenantHas } as any,
  );
  return { service, tenantHas };
};

describe('DeliverWebhookService.isHeldByPlan', () => {
  it("holds a person's subscription while the plan lacks api", async () => {
    const { service, tenantHas } = make({ id: 9, tenantId: 7 });
    await expect(service.isHeldByPlan(3)).resolves.toBe(true);
    expect(tenantHas).toHaveBeenCalledWith(7, PlanFeature.Api);
  });

  it('lets it go once the plan has api again', async () => {
    const { service } = make({ id: 9, tenantId: 7 }, { hasApi: true });
    await expect(service.isHeldByPlan(3)).resolves.toBe(false);
  });

  it("never holds an app's own subscription", async () => {
    const { service, tenantHas } = make({
      id: 9,
      tenantId: 7,
      appInstallationId: 11,
    });
    await expect(service.isHeldByPlan(3)).resolves.toBe(false);
    expect(tenantHas).not.toHaveBeenCalled();
  });

  it('holds nothing while enforcement is off', async () => {
    const { service } = make({ id: 9, tenantId: 7 }, { enforced: false });
    await expect(service.isHeldByPlan(3)).resolves.toBe(false);
  });
});
