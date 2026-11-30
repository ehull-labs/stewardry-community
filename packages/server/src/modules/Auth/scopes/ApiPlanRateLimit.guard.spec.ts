import { HttpException } from '@nestjs/common';
import { ThrottlerStorageService } from '@nestjs/throttler';
import { CLS_PLAIN_API_KEY_TENANT_ID } from '@/common/types/Scopes';
import {
  API_REQUESTS_PER_MINUTE,
  ApiPlanRateLimitGuard,
} from './ApiPlanRateLimit.guard';

const make = ({
  tenantId = 7 as number | null,
  limit = 2 as number | null,
  enforced = true,
} = {}) => {
  const cls = {
    isActive: () => true,
    get: (key: string) =>
      key === CLS_PLAIN_API_KEY_TENANT_ID ? tenantId : undefined,
  } as any;
  const planEntitlements = {
    enforced: () => enforced,
    limit: jest.fn(async () => limit),
  } as any;
  const storage = new ThrottlerStorageService();
  const guard = new ApiPlanRateLimitGuard(cls, planEntitlements, storage);
  const header = jest.fn();
  const context = {
    switchToHttp: () => ({ getResponse: () => ({ header }) }),
  } as any;
  return { guard, context, header, planEntitlements, storage };
};

describe('ApiPlanRateLimitGuard', () => {
  it('lets N plain-key requests through a minute and refuses the next with Retry-After', async () => {
    const { guard, context, header, planEntitlements } = make({ limit: 2 });
    await expect(guard.canActivate(context)).resolves.toBe(true);
    await expect(guard.canActivate(context)).resolves.toBe(true);

    const refused = guard.canActivate(context);
    await expect(refused).rejects.toBeInstanceOf(HttpException);
    await expect(refused).rejects.toMatchObject({ status: 429 });
    expect(header).toHaveBeenCalledWith('Retry-After', expect.any(Number));
    expect(header.mock.calls[0][1]).toBeGreaterThanOrEqual(1);
    expect(planEntitlements.limit).toHaveBeenCalledWith(
      7,
      API_REQUESTS_PER_MINUTE,
    );
  });

  it("keys the budget by organisation, so another's keys don't share it", async () => {
    const storage = make().storage;
    const first = make({ tenantId: 7, limit: 1 });
    const second = make({ tenantId: 8, limit: 1 });
    // One storage, as the real throttler storage is shared.
    (first.guard as any).storage = storage;
    (second.guard as any).storage = storage;

    await expect(first.guard.canActivate(first.context)).resolves.toBe(true);
    await expect(second.guard.canActivate(second.context)).resolves.toBe(true);
    await expect(first.guard.canActivate(first.context)).rejects.toMatchObject({
      status: 429,
    });
  });

  it('never counts a request without a plain key (web app, desktop, apps)', async () => {
    const { guard, context, planEntitlements } = make({
      tenantId: null,
      limit: 0,
    });
    for (let i = 0; i < 5; i++) {
      await expect(guard.canActivate(context)).resolves.toBe(true);
    }
    expect(planEntitlements.limit).not.toHaveBeenCalled();
  });

  it('applies no limit when the plan has none, or enforcement is off', async () => {
    for (const options of [{ limit: null }, { enforced: false, limit: 0 }]) {
      const { guard, context } = make(options);
      for (let i = 0; i < 5; i++) {
        await expect(guard.canActivate(context)).resolves.toBe(true);
      }
    }
  });

  it('names a storage key per organisation', () => {
    expect(ApiPlanRateLimitGuard.trackerFor(7)).toBe('api-plan:tenant:7');
  });
});
