import { ConfigService } from '@nestjs/config';
import { GenerateShareLink } from './GenerateInvoicePaymentLink.service';

describe('GenerateShareLink: one payment link per invoice', () => {
  const setup = (existing?: Record<string, any>) => {
    const insert = jest.fn(async (row) => ({ id: 1, ...row }));
    const patchAndFetchById = jest.fn(async (id, patch) => ({
      ...existing,
      id,
      ...patch,
    }));
    const listQuery = {
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      first: jest.fn().mockResolvedValue(existing),
    };
    const paymentLinkModel = {
      query: () => ({ ...listQuery, insert, patchAndFetchById }),
    };
    const service = new GenerateShareLink(
      { withTransaction: (work) => work({}) } as any,
      { emitAsync: jest.fn() } as any,
      { transform: jest.fn(async (link) => link) } as any,
      { getTenant: jest.fn().mockResolvedValue({ id: 3 }) } as any,
      new ConfigService({ app: { baseUrl: 'https://app.stewardry.co.uk' } }),
      (() => ({
        query: () => ({
          findById: () => ({ throwIfNotFound: async () => ({ id: 42 }) }),
        }),
      })) as any,
      paymentLinkModel as any,
    );
    return { service, insert, patchAndFetchById, listQuery };
  };

  it('creates the invoice’s link the first time, public by default', async () => {
    const { service, insert, listQuery } = setup(undefined);

    const link: any = await service.generatePaymentLink(42);

    expect(listQuery.where).toHaveBeenCalledWith({
      tenantId: 3,
      resourceType: 'SaleInvoice',
      resourceId: 42,
    });
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ publicity: 'public', expiryAt: null }),
    );
    expect(link.linkId).toEqual(expect.any(String));
  });

  it('reuses the existing link, so earlier emails keep working', async () => {
    const { service, insert, patchAndFetchById } = setup({
      id: 9,
      linkId: 'link-9',
      publicity: 'private',
    });

    const link: any = await service.generatePaymentLink(42, 'public');

    expect(insert).not.toHaveBeenCalled();
    expect(patchAndFetchById).toHaveBeenCalledWith(9, {
      publicity: 'public',
      expiryAt: null,
    });
    expect(link.linkId).toBe('link-9');
  });

  it('sets a hand-shared expiry at the end of that day', async () => {
    const { service, patchAndFetchById } = setup({ id: 9, linkId: 'link-9' });

    await service.generatePaymentLink(42, 'public', '2026-12-31');

    const { expiryAt } = patchAndFetchById.mock.calls[0][1];
    expect(expiryAt.getFullYear()).toBe(2026);
    expect(expiryAt.getMonth()).toBe(11);
    expect(expiryAt.getDate()).toBe(31);
    expect(expiryAt.getHours()).toBe(23);
  });
});
