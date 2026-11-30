import { CLS_REQ, ClsService } from 'nestjs-cls';
import { CLS_API_KEY_ID, CLS_API_KEY_SCOPES } from '@/common/types/Scopes';
import { callerMayReadTaxIdentifiers } from './TaxIdentifiersAccess';

/**
 * The request context as `AuthApiKeyAuthorization` and the CLS middleware
 * leave it.
 * @param {string | undefined} authorization - The Authorization header.
 * @param {Record<string, unknown>} values - What authentication stored.
 * @returns {ClsService}
 */
function contextWith(
  authorization: string | undefined,
  values: Record<string | symbol, unknown> = {},
): ClsService {
  const store: Record<string | symbol, unknown> = {
    [CLS_REQ]: { headers: authorization ? { authorization } : {} },
    ...values,
  };
  return { get: (key: string | symbol) => store[key] } as unknown as ClsService;
}

const API_KEY = 'Bearer bc_abc123';
const OWN_ORGANIZATION = 'org-own';

const apiKeyContext = (scopes: string[] | null) =>
  contextWith(API_KEY, {
    [CLS_API_KEY_ID]: 7,
    [CLS_API_KEY_SCOPES]: scopes,
    organizationId: OWN_ORGANIZATION,
  });

describe('callerMayReadTaxIdentifiers', () => {
  it('lets the signed-in webapp read them', () => {
    expect(callerMayReadTaxIdentifiers(contextWith('Bearer eyJhbGciOi'))).toBe(
      true,
    );
  });

  it('lets an API key holding the tax identifiers scope read them', () => {
    expect(
      callerMayReadTaxIdentifiers(
        apiKeyContext(['company_tax_identifiers:read']),
      ),
    ).toBe(true);
  });

  it('keeps them from an API key with only organization:read', () => {
    expect(
      callerMayReadTaxIdentifiers(apiKeyContext(['organization:read'])),
    ).toBe(false);
  });

  it('lets a full access key that was never scoped read them', () => {
    expect(callerMayReadTaxIdentifiers(apiKeyContext(null))).toBe(true);
  });

  it('keeps them from an API key whose scopes are unknown', () => {
    expect(callerMayReadTaxIdentifiers(contextWith(API_KEY))).toBe(false);
  });
  describe('for another organisation', () => {
    it('keeps them from an API key, whatever its scopes', () => {
      expect(
        callerMayReadTaxIdentifiers(
          apiKeyContext(['company_tax_identifiers:read']),
          'org-other',
        ),
      ).toBe(false);
      expect(
        callerMayReadTaxIdentifiers(apiKeyContext(null), 'org-other'),
      ).toBe(false);
    });

    it('lets an API key read its own organisation by its scopes', () => {
      expect(
        callerMayReadTaxIdentifiers(apiKeyContext(null), OWN_ORGANIZATION),
      ).toBe(true);
    });

    it('lets the signed-in webapp read them', () => {
      expect(
        callerMayReadTaxIdentifiers(
          contextWith('Bearer eyJhbGciOi'),
          'org-other',
        ),
      ).toBe(true);
    });
  });
});
