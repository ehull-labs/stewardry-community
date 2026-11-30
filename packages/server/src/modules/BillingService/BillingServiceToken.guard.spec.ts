import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { BillingServiceTokenGuard } from './BillingServiceToken.guard';

const TOKEN = 'billing-service-token-0123456789';

const make = ({
  token = TOKEN as string | null,
  tenant = { id: 7, organizationId: 'org-7' } as unknown,
  owner = { userId: 3 } as unknown,
} = {}) => {
  const cls = { set: jest.fn() };
  const config = {
    get: (key: string) => (key === 'billingService.token' ? token : undefined),
  } as any;
  const tenantModel = {
    query: () => ({ findOne: jest.fn(async () => tenant) }),
  } as any;
  const userTenantModel = {
    query: () => ({ findOne: jest.fn(async () => owner) }),
  } as any;
  const initModels = jest.fn(async () => true);
  const guard = new BillingServiceTokenGuard(
    config,
    cls as any,
    tenantModel,
    userTenantModel,
    initModels,
  );
  return { guard, cls, initModels };
};

const context = (authorization: string | undefined, organizationId = 'org-7') =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({
        headers: authorization ? { authorization } : {},
        params: { organizationId },
      }),
    }),
  }) as any;

describe('BillingServiceTokenGuard', () => {
  it('refuses a request without a token', async () => {
    const { guard } = make();
    await expect(guard.canActivate(context(undefined))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('refuses a wrong token, including one of a different length', async () => {
    const { guard } = make();
    for (const header of [
      `Bearer ${TOKEN.slice(0, -1)}x`,
      `Bearer ${TOKEN}extra`,
      TOKEN,
    ]) {
      await expect(guard.canActivate(context(header))).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    }
  });

  it('refuses every token while no billing service is configured', async () => {
    const { guard } = make({ token: null });
    await expect(
      guard.canActivate(context('Bearer undefined')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(guard.canActivate(context('Bearer '))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('answers 404 for an organisation that does not exist', async () => {
    const { guard, cls } = make({ tenant: null });
    await expect(
      guard.canActivate(context(`Bearer ${TOKEN}`, 'nope')),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(cls.set).not.toHaveBeenCalled();
  });

  it("acts as the organisation's owner once the token matches", async () => {
    const { guard, cls, initModels } = make();
    await expect(guard.canActivate(context(`Bearer ${TOKEN}`))).resolves.toBe(
      true,
    );
    expect(cls.set).toHaveBeenCalledWith('organizationId', 'org-7');
    expect(cls.set).toHaveBeenCalledWith('userId', 3);
    expect(initModels).toHaveBeenCalled();
  });
});
