import { Reflector } from '@nestjs/core';
import { PaymentLinkResolver } from './PaymentLinkResolver.service';
import { PaymentLinksController } from './PaymentLinks.controller';
import { IS_PUBLIC_ROUTE } from '@/modules/Auth/Auth.constants';
import {
  ERROR_PAYMENT_LINK_EXPIRED,
  ERROR_PAYMENT_LINK_NOT_SHARED,
} from './payment-link.utils';

describe('PaymentLinkResolver', () => {
  const setup = (link: Record<string, any>, headerOrganizationId?: string) => {
    const store = new Map<string, any>([
      ['organizationId', headerOrganizationId],
    ]);
    const cls = {
      get: (key: string) => store.get(key),
      set: (key: string, value: any) => store.set(key, value),
    };
    const linkQuery = {
      findOne: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      throwIfNotFound: jest.fn().mockResolvedValue({
        id: 1,
        tenantId: 3,
        resourceId: 42,
        ...link,
      }),
    };
    const tenantQuery = {
      findById: jest.fn().mockReturnThis(),
      throwIfNotFound: jest
        .fn()
        .mockResolvedValue({ organizationId: 'org_owner' }),
    };
    const resolver = new PaymentLinkResolver(
      cls as any,
      { query: () => linkQuery } as any,
      { query: () => tenantQuery } as any,
    );
    return { resolver, store };
  };

  it('resolves a shared link and switches to the organisation that owns it', async () => {
    const { resolver, store } = setup({ publicity: 'public' }, 'org_other');

    const link = await resolver.resolveInvoiceLink('abc');

    expect(link.resourceId).toBe(42);
    expect(store.get('organizationId')).toBe('org_owner');
  });

  it('refuses a link that was never shared, even when the request claims the owning organisation', async () => {
    const { resolver, store } = setup({ publicity: 'private' }, 'org_owner');

    await expect(resolver.resolveInvoiceLink('abc')).rejects.toMatchObject({
      errorType: ERROR_PAYMENT_LINK_NOT_SHARED,
    });
    expect(store.get('organizationId')).toBe('org_owner');
  });

  it('refuses an expired link', async () => {
    const { resolver } = setup({
      publicity: 'public',
      expiryAt: '2020-01-01T00:00:00Z',
    });

    await expect(resolver.resolveInvoiceLink('abc')).rejects.toMatchObject({
      errorType: ERROR_PAYMENT_LINK_EXPIRED,
    });
  });
});

describe('PaymentLinksController', () => {
  it('is public: the invoice customer never signs in', () => {
    expect(new Reflector().get(IS_PUBLIC_ROUTE, PaymentLinksController)).toBe(
      true,
    );
  });
});
