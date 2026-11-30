import { NotFoundException } from '@nestjs/common';
import { CLS_API_KEY_ID } from '@/common/types/Scopes';
import { GetCurrentApiKeyService } from './GetCurrentApiKey.service';

const make = (keyId: number | undefined, found: unknown) => {
  const findById = jest.fn(async () => found);
  const service = new GetCurrentApiKeyService(
    {
      get: (name: string) => (name === CLS_API_KEY_ID ? keyId : undefined),
    } as any,
    { query: () => ({ findById }) } as any,
  );
  return { service, findById };
};

describe('GetCurrentApiKeyService', () => {
  it('describes the key the request came in with, and nothing more', async () => {
    const expiresAt = new Date('2027-01-01T00:00:00Z');
    const { service, findById } = make(5, {
      id: 5,
      client: 'desktop',
      scopes: ['invoices:read'],
      expiresAt,
      keyHash: 'secret',
      name: 'Laptop',
    });

    await expect(service.getCurrentApiKey()).resolves.toEqual({
      id: 5,
      client: 'desktop',
      scopes: ['invoices:read'],
      expiresAt,
    });
    expect(findById).toHaveBeenCalledWith(5);
  });

  it('gives nulls for a key with no client, scopes or expiry', async () => {
    const { service } = make(5, { id: 5 });
    await expect(service.getCurrentApiKey()).resolves.toEqual({
      id: 5,
      client: null,
      scopes: null,
      expiresAt: null,
    });
  });

  it('is not found for a session, which has no key', async () => {
    const { service, findById } = make(undefined, undefined);
    await expect(service.getCurrentApiKey()).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(findById).not.toHaveBeenCalled();
  });
});
